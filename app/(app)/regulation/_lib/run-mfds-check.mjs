// 식약처 공지·공고·국외법령(2026-12-09, 77단계) 따로 돌리기. 규칙은 mfds-posts.ts. 기본은 보기만(DB 에 쓰지 않음).
//   (기본)            RSS 3개를 받아 게시판마다 글 수 / 품목에 걸린 글 / 겹쳐서 뺀 글 / 넣을 줄을 보여 준다. --since=YYYY-MM-DD(기본: 받은 글 전부)
//   --test-name=에탄올 품목 목록에 시험용 이름 하나를 메모리에서만 더해 걸리는 글 수를 본다(DB 에 넣지 않음, 저장 안 함)
//   --history         공고 게시판 목록 화면에서 --since(기본 2026-01-01)~오늘 글을 제목으로 거른다. --board=ntc0003 이면 공지 게시판
//   --write           위 결과의 넣을 줄을 변경 내역에 넣는다(담당자 승인 뒤에만). --history 와 함께면 감지일 = 게시일 09:00(서울)
// 실행(저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-mfds-check.mjs" --test-name=에탄올

import "./ts-hooks.mjs";

const argv = process.argv.slice(2);
const opt = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const history = argv.includes("--history");
const write = argv.includes("--write");
const testName = opt("test-name");
if (write && testName) {
  console.error("--test-name 과 --write 는 같이 쓸 수 없습니다(시험 이름은 저장하지 않음).");
  process.exit(1);
}

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const { loadItemList, loadCustomItems } = await import("./item-list.ts");
const { getMfdsBoardAdapter } = await import("../_adapters/mfds-board/index.ts");
const m = await import("./mfds-posts.ts");
const { koItemMentions } = await import("./item-mention.ts");

const db = createSupabaseAdminClient();
const adapter = getMfdsBoardAdapter();
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const items = m.mfdsItems(await loadItemList(db), await loadCustomItems(db));
if (testName) items.push({ no: 9999, nameKo: testName, hs6: "", cas: "", addedOn: null });
console.log(`품목 ${items.length}개${testName ? ` (시험 이름 "${testName}" 포함, 메모리에서만)` : ""}`);

// 맞추기 확인(70단계 규칙): 다른 말 속 이름은 걸리지 않아야 한다
const probe = [
  ["구성요소 변경", "요소"],
  ["스페인산 올리브유", "인산"],
  ["공업용요소 수입", "요소"],
  ["인산 기준 개정", "인산"],
];
for (const [text, name] of probe) {
  const it = items.find((x) => x.nameKo === name);
  if (it) console.log(`  맞추기 확인: "${text}" → ${koItemMentions(text, [it]).length ? "걸림" : "안 걸림"}`);
}

let posts;
let since;
const t0 = Date.now();
if (history) {
  since = opt("since") ?? "2026-01-01";
  const board = opt("board") ?? "ntc0004";
  posts = await m.fetchMfdsList(adapter, board, since, today);
  console.log(`\n== 올해 이력: ${m.MFDS_BOARD_KO[board]} 게시판 목록 ${since}~${today} · 글 ${posts.length} · 요청 ${adapter.calls()}번 · ${((Date.now() - t0) / 1000).toFixed(1)}초 (제목만 봄)`);
} else {
  const got = await m.fetchMfdsRss(adapter);
  posts = got.posts;
  since = opt("since") ?? "2000-01-01";
  console.log(`\n== RSS 3개 · 요청 ${adapter.calls()}번 · ${((Date.now() - t0) / 1000).toFixed(1)}초${got.errors.length ? ` · 실패: ${got.errors.join(" / ")}` : ""}`);
}

const plan = await m.planMfds(db, posts, items, since);
for (const board of m.MFDS_BOARDS) {
  const ps = posts.filter((p) => p.board === board && p.postedOn >= since);
  if (history && ps.length === 0) continue;
  const ls = plan.lines.filter((l) => l.post.board === board);
  const dates = ps.map((p) => p.postedOn).sort();
  console.log(
    `${m.MFDS_BOARD_KO[board]}(${board}): 글 ${ps.length}${dates.length ? ` (${dates[0]}~${dates.at(-1)})` : ""} / 품목에 걸린 글 ${ls.filter((l) => l.hits.length).length} / 겹쳐서 뺀 글 ${ls.filter((l) => l.duplicateOf).length}` +
      ` / 추가 전 글이라 뺀 것 ${ls.filter((l) => !l.hits.length && l.tooEarly.length).length}${m.MFDS_SAVE_BOARDS.includes(board) ? "" : " (저장 안 함: 탭 정하기 전)"}`,
  );
}
for (const l of plan.lines) {
  console.log(`  - ${l.post.postedOn} [${m.MFDS_BOARD_KO[l.post.board]}] ${l.post.title}`);
  for (const h of l.hits) console.log(`      ${h.no}. ${h.nameKo} — ${h.where.join("·")}에서 "${h.terms.join(", ")}"${l.savedNos.includes(h.no) ? " (이미 있음)" : ""}`);
  if (l.tooEarly.length) console.log(`      추가 전 글이라 뺌: ${l.tooEarly.join(", ")}`);
  if (l.duplicateOf) console.log(`      겹침 → 넣지 않음: ${l.duplicateOf}`);
  console.log(`      ${l.post.url}`);
}
console.log(`\n넣을 변경 내역 줄: ${plan.changes.length}`);

if (write) {
  const n = await m.applyMfds(db, plan, new Date(), history);
  console.log(`변경 내역에 ${n}줄 넣었습니다.`);
} else {
  console.log("(보기만, DB 에 쓰지 않음)");
}
