// 사료검사기준 [별표 5] 수입신고대상 사료의 품목(2026-12-09, 80단계) 따로 돌리기. 규칙은 feed-inspection.ts. 기본은 보기만(DB 에 쓰지 않음).
//   (기본)   지금 판 별표 5 에서 우리 품목 HS 가 든 줄
//   --history  --since(기본 2026-01-01) 이후 발령된 판마다 바로 앞 판과 별표 5 를 비교한 변경 줄(올해 이력)
//   --write    --history 결과를 변경 내역에 넣는다(field "[과거 이력] 사료 수입신고 대상…", 감지일 = 발령일 09:00 서울, 메일 없음). 담당자 승인 뒤에만.
//              같은 품목·HS·발령일·종류 줄이 이미 있으면 넣지 않는다.
// 실행(저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-feed-check.mjs" --history

import "./ts-hooks.mjs";

const argv = process.argv.slice(2);
const opt = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const history = argv.includes("--history");
const write = argv.includes("--write");
if (write && !history) {
  console.error("--write 는 --history 와 함께만 씁니다.");
  process.exit(1);
}

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const { loadItemList } = await import("./item-list.ts");
const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
const f = await import("./feed-inspection.ts");

const db = createSupabaseAdminClient();
const adapter = getLawAdapter();
if (adapter.source !== "real") {
  console.error("REGULATION_LAW_OC 가 없어 샘플입니다. 실제 키로 돌려 주세요.");
  process.exit(1);
}
const items = await loadItemList(db);
const all = (await adapter.searchHistory("admrul", f.FEED_RULE))
  .filter((v) => v.name.replace(/\s/g, "") === f.FEED_RULE && /^\d+$/.test(v.versionKey))
  .filter((v, i, arr) => arr.findIndex((x) => x.versionKey === v.versionKey) === i)
  .sort((a, b) => String(a.promulgatedOn).localeCompare(String(b.promulgatedOn)) || a.versionKey.localeCompare(b.versionKey));
console.log(`${f.FEED_RULE} 판 ${all.length}개: ${all.map((v) => `${v.promulgatedOn}(제${v.promulgationNo}호)`).join(", ")}`);

if (!history) {
  const cur = all.at(-1);
  const hits = f.feedItemHits(await f.loadFeedTable(adapter, cur.versionKey), items);
  console.log(`\n지금 판 ${cur.promulgatedOn} 별표 5 우리 품목 ${hits.length}줄:`);
  for (const h of hits) console.log(`  ${f.feedHitText(h)}`);
  console.log("\n(보기만, DB 에 쓰지 않음)");
  process.exit(0);
}

const since = opt("since") ?? "2026-01-01";
const changes = [];
const fails = [];
for (let i = 0; i < all.length; i++) {
  const v = all[i];
  if (String(v.promulgatedOn) < since) continue;
  const prev = all[i - 1];
  if (!prev) {
    console.log(`\n${v.promulgatedOn} 판: 앞 판이 없어 기준으로만 둡니다.`);
    continue;
  }
  try {
    const before = f.feedItemHits(await f.loadFeedTable(adapter, prev.versionKey), items);
    const after = f.feedItemHits(await f.loadFeedTable(adapter, v.versionKey), items);
    const rows = f.feedChanges(f.feedDiff(before, after), v, true);
    console.log(`\n${v.promulgatedOn} 판(제${v.promulgationNo}호, ${v.revisionType}) ↔ 앞 판 ${prev.promulgatedOn}(제${prev.promulgationNo}호): 앞 판 우리 품목 ${before.length}줄 → 새 판 ${after.length}줄, 변경 ${rows.length}줄`);
    for (const h of before) console.log(`  앞 판: ${f.feedHitText(h)}`);
    for (const h of after) console.log(`  새 판: ${f.feedHitText(h)}`);
    for (const c of rows) console.log(`  ${c.change_type} | ${c.item_no}. | ${c.key} | ${c.after_value ?? c.before_value}`);
    changes.push(...rows);
  } catch (e) {
    const msg = `${v.promulgatedOn} 판 별표 5 를 열지 못함: ${e instanceof Error ? e.message : String(e)}`;
    fails.push(msg);
    console.log(`\n${msg} → 매일 확인이었다면 "고시 개정" 줄에 원문 확인 안내만 붙입니다.`);
  }
}
console.log(`\n넣을 변경 내역 줄(올해 이력): ${changes.length}${fails.length ? ` / 별표 못 연 판 ${fails.length}` : ""}`);

if (write && changes.length) {
  const fresh = [];
  for (const c of changes) {
    const { data, error } = await db.from("regulation_changes").select("id").eq("source", "law").eq("field", c.field).eq("key", c.key).eq("item_no", c.item_no).eq("change_type", c.change_type).eq("revised_on", c.revised_on).limit(1);
    if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
    if (!data?.length) fresh.push({ ...c, detected_at: new Date(`${c.revised_on}T09:00:00+09:00`).toISOString() });
  }
  if (fresh.length) {
    const { error } = await db.from("regulation_changes").insert(fresh);
    if (error) throw new Error(`regulation_changes 저장 실패: ${error.message}`);
  }
  console.log(`변경 내역에 ${fresh.length}줄 넣었습니다(이미 있어 뺀 줄 ${changes.length - fresh.length}).`);
} else {
  console.log("(보기만, DB 에 쓰지 않음)");
}
