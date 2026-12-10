// 수입식품정보마루 3개 목록(2026-12-09, 78단계) 따로 돌리기. 규칙은 impfood.ts. 기본은 보기만(DB 에 쓰지 않음).
//   (기본)       매일 확인과 같은 범위(검사지시 2쪽·수입금지 1쪽·부적합 1쪽 + 새 글 상세)로 고른 결과
//   --verify     검증용 과거 시험: 검사지시 전체 기간을 품목 이름(다른 이름 포함)마다 제목 검색 → 같은 규칙으로 거른 결과(걸린 글은 상세까지).
//                검색에 나왔지만 규칙으로 빠진 글(다른 말 속 이름)도 보여 준다. 저장하지 않는다.
//   --year       올해 이력: --since(기본 2026-01-01) 이후 검사지시·수입금지·부적합 전부. --details 면 검사지시·수입금지 상세도 모두 연다.
//   --write      위 결과의 넣을 줄을 변경 내역에 넣는다(담당자 승인 뒤에만, --verify 와는 같이 못 씀). --year 와 함께면 감지일 = 등록일 09:00(서울)
// 실행(저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-impfood-check.mjs" --verify

import "./ts-hooks.mjs";

const argv = process.argv.slice(2);
const opt = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const verify = argv.includes("--verify");
const year = argv.includes("--year");
const details = argv.includes("--details");
const write = argv.includes("--write");
if (write && verify) {
  console.error("--verify 는 보기만 합니다(--write 와 같이 못 씀).");
  process.exit(1);
}

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const { loadItemList, loadCustomItems } = await import("./item-list.ts");
const { kotraItemNames } = await import("./kotra-match.ts");
const { getImpfoodAdapter } = await import("../_adapters/impfood/index.ts");
const m = await import("./impfood.ts");
const { mfdsItems } = await import("./mfds-posts.ts");

const db = createSupabaseAdminClient();
const adapter = getImpfoodAdapter();
const now = new Date();
const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const list = await loadItemList(db);
const items = mfdsItems(list, await loadCustomItems(db));
const t0 = Date.now();
const errors = [];
let posts;
let since;
let extra = "";

if (verify) {
  const names = [...new Set(kotraItemNames(list).map((n) => n.name))];
  const found = new Map();
  for (const name of names) for (const p of await m.fetchImpfoodList(adapter, "order", { titleWord: name, limit: 50, maxPages: 5 })) found.set(p.id, p);
  const all = [...found.values()];
  // 제목으로 걸리는 글만 상세를 연다(나머지는 제목만)
  const { itemHitsIn } = await import("./mfds-posts.ts");
  posts = await m.readDetails(adapter, all, (p) => itemHitsIn([{ where: "제목", text: p.title }], items, p.postedOn).hits.length > 0, errors);
  since = { order: "2000-01-01", ban: "2000-01-01", fail: "2000-01-01" };
  const plan0 = await m.planImpfood(db, posts, items, since);
  const hitIds = new Set(plan0.lines.filter((l) => l.hits.length).map((l) => l.post.id));
  const dropped = all.filter((p) => !hitIds.has(p.id));
  extra = `\n검색어 ${names.length}개(품목 이름·다른 이름)로 제목 검색 → 나온 글 ${all.length}건, 규칙으로 뺀 글 ${dropped.length}건:\n` + dropped.map((p) => `  - ${p.postedOn} ${p.title}`).join("\n");
  console.log(`== 검증용 과거 시험(검사지시 전체 기간 제목 검색) · 요청 ${adapter.calls()}번 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
} else if (year) {
  const from = opt("since") ?? "2026-01-01";
  const listed = [];
  for (const board of m.IMPFOOD_BOARDS) listed.push(...(await m.fetchImpfoodList(adapter, board, { since: from, limit: 50 })));
  posts = await m.readDetails(adapter, listed, () => details, errors);
  since = { order: from, ban: from, fail: from };
  console.log(`== 올해 이력 ${from}~${today}${details ? " (상세 모두)" : " (제목·목록 칸만)"} · 요청 ${adapter.calls()}번 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
} else {
  const lastSeen = await m.loadLastSeen(db);
  const f = await m.fetchImpfoodDaily(adapter, lastSeen, now);
  posts = f.posts;
  errors.push(...f.errors);
  since = m.impfoodDailySince(now);
  console.log(`== 매일 확인 범위 · 지난 마지막 번호 ${lastSeen ? `order=${lastSeen.order} ban=${lastSeen.ban}` : "없음(최근 7일 글만 상세)"} · 요청 ${adapter.calls()}번 · ${((Date.now() - t0) / 1000).toFixed(1)}초`);
  console.log(`   다음 기록에 남길 것: ${m.lastSeenNote(f.listed, lastSeen)}`);
}
if (errors.length) console.log(`실패: ${errors.join(" / ")}`);

const plan = await m.planImpfood(db, posts, items, since);
for (const board of m.IMPFOOD_BOARDS) {
  const ls = plan.lines.filter((l) => l.post.board === board);
  const opened = posts.filter((p) => p.board === board && p.detailRead).length;
  console.log(
    `${m.IMPFOOD_BOARD_KO[board]}: 본 글 ${plan.seen[board]}${board === "fail" ? "" : ` (상세 ${opened})`} / 품목에 걸린 글 ${ls.filter((l) => l.hits.length).length} / 겹쳐서 뺀 글 ${ls.filter((l) => l.duplicateOf).length} / 추가 전 글이라 뺀 것 ${ls.filter((l) => !l.hits.length && l.tooEarly.length).length}`,
  );
}
for (const l of plan.lines) {
  console.log(`  - ${l.post.postedOn} [${m.IMPFOOD_BOARD_KO[l.post.board]}] ${l.post.title}`);
  for (const h of l.hits) console.log(`      ${h.no}. ${h.nameKo} — ${h.where.join("·")}에서 "${h.terms.join(", ")}"${l.savedNos.includes(h.no) ? " (이미 있음)" : ""}`);
  if (l.post.targets.length) console.log(`      대상 줄: ${l.post.targets.join(" / ")}`);
  console.log(`      저장할 한 줄: ${m.impfoodAfterValue(l.post)}`);
  if (l.tooEarly.length) console.log(`      추가 전 글이라 뺌: ${l.tooEarly.join(", ")}`);
  if (l.duplicateOf) console.log(`      겹침 → 넣지 않음: ${l.duplicateOf}`);
  console.log(`      ${l.post.url}`);
}
if (extra) console.log(extra);
console.log(`\n넣을 변경 내역 줄: ${plan.changes.length}`);
if (write) {
  const n = await m.applyImpfood(db, plan, now, year);
  console.log(`변경 내역에 ${n}줄 넣었습니다.`);
} else {
  console.log("(보기만, DB 에 쓰지 않음)");
}
