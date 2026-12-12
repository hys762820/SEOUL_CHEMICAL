// 전략물자수출입고시 별표 비교(2026-12-09, 82단계) 따로 돌리기. 규칙은 strategic-goods.ts. 기본은 보기만(DB 에 쓰지 않음).
//   (기본)     지금 판 별표 2·2의2·3 에서 우리 품목(해당 / 조건부)
//   --history  --since(기본 2026-01-01) 이후 발령된 판마다 바로 앞 판과 비교한 변경 줄(올해 이력)
//   --fake     가짜 값 시험(저장 안 함): 통제 목록에 실제로 있는 물질(시아노겐 클로라이드 CAS 506-77-4)을 가짜 품목으로 더해 "해당"으로 잡히는지,
//              그리고 추가 1·해제 1·조건 변경 1 줄이 만들어지는지
//   --write    --history 결과를 변경 내역에 넣는다(field "[과거 이력] 전략물자 해당…", 감지일 = 발령일 09:00 서울, 메일 없음). 담당자 승인 뒤에만.
// 실행(저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-strategic-check.mjs" --history

import "./ts-hooks.mjs";

const argv = process.argv.slice(2);
const opt = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const history = argv.includes("--history");
const fake = argv.includes("--fake");
const write = argv.includes("--write");
if (write && !history) {
  console.error("--write 는 --history 와 함께만 씁니다.");
  process.exit(1);
}

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const { loadItemList } = await import("./item-list.ts");
const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
const s = await import("./strategic-goods.ts");
const { strategicHitText } = await import("./strategic-view.ts");

const db = createSupabaseAdminClient();
const adapter = getLawAdapter();
if (adapter.source !== "real") {
  console.error("REGULATION_LAW_OC 가 없어 샘플입니다. 실제 키로 돌려 주세요.");
  process.exit(1);
}
const items = await loadItemList(db);
const all = (await adapter.searchHistory("admrul", s.STRATEGIC_RULE, { from: "2024-01-01" }))
  .filter((v) => v.name === s.STRATEGIC_RULE && /^\d+$/.test(v.versionKey))
  .filter((v, i, arr) => arr.findIndex((x) => x.versionKey === v.versionKey) === i)
  .sort((a, b) => String(a.promulgatedOn).localeCompare(String(b.promulgatedOn)) || a.versionKey.localeCompare(b.versionKey));
console.log(`${s.STRATEGIC_RULE} 판(2024~) ${all.length}개: ${all.map((v) => `${v.promulgatedOn}(제${v.promulgationNo}호)`).join(", ")}`);

const show = (label, r) => {
  console.log(`\n[${label}] 별표 읽기: ${r.reads.map((x) => `${x.annex} ${x.format ?? "못 읽음"}${x.paras ? `(문단 ${x.paras})` : ""}${x.error ? ` — ${x.error}` : ""}`).join(" · ")}`);
  for (const h of r.hits) console.log(`  ${strategicHitText(h)} | ${h.evidence}`);
  if (!r.hits.length) console.log("  우리 품목 없음");
};

if (fake) {
  const cur = all.at(-1);
  // 가짜 품목: 실제 이름·CAS(영문 이름은 추가 품목의 해외 검색 이름 칸으로). 번호 9001 이라 실제 품목과 섞이지 않는다
  const probe = [...items, { no: 9001, nameKo: "시아노겐 클로라이드", cas: "506-77-4", hs6: "", hsk10: [], custom: true, overseasNames: { en: "cyanogen chloride", enAlt: [] } }];
  const r = await s.loadStrategicHits(adapter, cur.versionKey, probe);
  show(`가짜 품목 더한 지금 판 ${cur.promulgatedOn}`, r);
  const real = r.hits.filter((h) => h.no !== 9001);
  const f = r.hits.find((h) => h.no === 9001);
  // 앞 판 = 지금 판에서 가짜 품목을 빼고, 질산칼륨을 "해당"으로 바꾸고, 없는 줄 하나를 더한 것
  const before = [
    ...real.map((h) => (h.no === 18 ? { ...h, status: "해당" } : h)),
    { no: 5, nameKo: "가성소다", annex: "별표 2", ctrl: "1C999", status: "해당", via: "CAS", evidence: "(가짜 줄)" },
  ];
  const d = s.strategicDiff(before, r.hits);
  console.log(`\n[가짜 비교] 추가 ${d.added.length} · 해제 ${d.removed.length} · 조건 변경 ${d.changed.length}${f ? "" : " (가짜 품목이 안 잡힘!)"}`);
  for (const c of s.strategicChanges(d, { promulgatedOn: "2027-01-02", effectiveOn: "2027-01-02", promulgationNo: "2027-1" })) console.log(`  ${JSON.stringify(c)}`);
  process.exit(0);
}

if (!history) {
  const cur = all.at(-1);
  show(`지금 판 ${cur.promulgatedOn} 제${cur.promulgationNo}호`, await s.loadStrategicHits(adapter, cur.versionKey, items));
  console.log("\n(보기만, DB 에 쓰지 않음)");
  process.exit(0);
}

const since = opt("since") ?? "2026-01-01";
const changes = [];
const fails = [];
let prevRead = null;
for (let i = 0; i < all.length; i++) {
  const v = all[i];
  if (String(v.promulgatedOn) < since) continue;
  const prev = all[i - 1];
  if (!prev) continue;
  const before = prevRead?.key === prev.versionKey ? prevRead.r : await s.loadStrategicHits(adapter, prev.versionKey, items);
  const after = await s.loadStrategicHits(adapter, v.versionKey, items);
  prevRead = { key: v.versionKey, r: after };
  console.log(`\n==== ${v.promulgatedOn} 판(제${v.promulgationNo}호) ↔ 앞 판 ${prev.promulgatedOn}(제${prev.promulgationNo}호)`);
  show(`앞 판 ${prev.promulgatedOn}`, before);
  show(`새 판 ${v.promulgatedOn}`, after);
  if (before.unreadable.length || after.unreadable.length) {
    fails.push(`${v.promulgatedOn}: ${[...before.unreadable, ...after.unreadable].join(" / ")}`);
    console.log(`  → 별표를 못 읽어 "고시 개정" 줄 + 원문 확인 안내만(비교 줄 없음)`);
    continue;
  }
  const d = s.strategicDiff(before.hits, after.hits);
  const rows = s.strategicChanges(d, v, true);
  console.log(`  비교: 추가 ${d.added.length} · 해제 ${d.removed.length} · 조건 변경 ${d.changed.length} → 변경 줄 ${rows.length}`);
  for (const c of rows) console.log(`  ${c.change_type} | ${c.key} | ${c.before_value ?? ""} → ${c.after_value ?? ""}`);
  changes.push(...rows);
}
console.log(`\n넣을 변경 내역 줄(올해 이력): ${changes.length}${fails.length ? ` / 별표 못 읽은 판 ${fails.length}` : ""}`);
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
