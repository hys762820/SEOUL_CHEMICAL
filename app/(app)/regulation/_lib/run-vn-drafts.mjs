// 베트남 정부 포털 법령 초안 의견수렴(www.chinhphu.vn) 수집 실행(2026-12-10, 11단계). 06:30 해외 확인·예약 경로에는 아직 연결하지 않았다.
// 로직은 vn-drafts.ts, 화면 읽기는 _adapters/overseas/vn-chinhphu/.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-vn-drafts.mjs" [옵션]
// 옵션:
//   (옵션 없음)          매일: 목록 첫 화면 1번(의견수렴 중 전부 + 마감 최근 10건) + 관련 초안(제목에 품목·HS·규제 단어)의 새 문서 ID 상세 1번씩. 기본은 dry-run(표는 읽기만).
//   --history --since=2026-01-01 [--max-pages=40]   이력: 마감 표를 since 까지 쪽 넘김(postback, 2.5초 간격). 처음 기준 등록(알림 없음).
//   --no-details         상세를 묻지 않는다(부처·게시일 비움, "상세 미확인").
//   --sample-dir=<폴더>   사이트 대신 받아 둔 화면으로(list1.html, pb-p2.html …, d<ID>.html). 요청 0번.
//   --save-dir=<폴더>     실제 사이트에서 받은 화면을 그 폴더에 저장(같은 이름 규칙, 다음에는 --sample-dir 로 요청 0번). 저장소 밖 폴더를 쓴다.
//   --write              표에 쓰고 collection_runs 에 기록(migration 과 별도 승인 뒤에만. 지금은 쓰지 않는다).

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const history = has("--history");
const since = valueOf("--since") ?? "2026-01-01";
const maxPages = Number(valueOf("--max-pages") ?? "40");
const sampleDir = valueOf("--sample-dir");
if (write && sampleDir) {
  console.error("--write 는 --sample-dir 과 같이 쓰지 않습니다.");
  process.exit(2);
}

const { createDraftReal, createDraftSample } = await import("../_adapters/overseas/vn-chinhphu/index.ts");
const V = await import("./vn-drafts.ts");
const { loadItemList } = await import("./item-list.ts");
const hasDb = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
const db = hasDb ? (await import("@/lib/supabase/admin")).createSupabaseAdminClient() : null;

let adapter;
if (sampleDir) {
  const read = (f) => fs.readFileSync(path.join(sampleDir, f), "utf8");
  const pages = ["list1.html", ...fs.readdirSync(sampleDir).filter((f) => /^pb-p\d+\.html$/.test(f)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))].map(read);
  const details = Object.fromEntries(fs.readdirSync(sampleDir).filter((f) => /^d\d+\.html$/.test(f)).map((f) => [f.match(/\d+/)[0], read(f)]));
  adapter = createDraftSample({ pages, details });
} else {
  // --save-dir=<폴더>: 받은 화면을 저장해 두고(저장소 밖 폴더), 다음 dry-run 은 --sample-dir 로 요청 없이
  const saveDir = valueOf("--save-dir");
  if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
  adapter = createDraftReal(saveDir ? { onPage: (name, html) => fs.writeFileSync(path.join(saveDir, name), html) } : {});
}

const startedAt = new Date();
const now = startedAt.toISOString();
const items = await loadItemList(db);
const loaded = db ? await V.loadDraftRows(db) : { rows: new Map(), note: "DB 설정 없음" };
const baseline = history || loaded.rows.size === 0;
console.log(`== 베트남 정부 포털 법령 초안 (${sampleDir ? "받아 둔 화면" : "실제 사이트"}, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"}) ${history ? `이력 ${since} 이후` : "매일"}`);
if (loaded.note) console.log(`  저장된 줄 읽기: ${loaded.note}`);
console.log(`  저장된 초안 줄 ${loaded.rows.size} → ${baseline ? "기준 등록(알림 없음)" : "매일 비교"}`);
let ok = true;
let errorText = "";
try {
  const { list, pages, stopReason } = await V.collectDraftList(adapter, { history, since, maxPages });
  const listCalls = adapter.calls;
  const details = await V.collectDraftDetails(adapter, list, loaded.rows, items, { skip: has("--no-details") });
  const plan = V.planDrafts({ list, details, existing: loaded.rows, items, now, baseline });
  console.log(`  목록 ${pages}쪽(${stopReason}) 줄 ${list.length}(의견수렴 중 ${list.filter((x) => x.status === "open").length}) · 요청: 목록 ${listCalls} + 상세 ${adapter.calls - listCalls} = ${adapter.calls}번`);
  console.log(`  새 줄 ${plan.inserts.length} · 고칠 줄 ${plan.updates.length} · 알림 후보 ${plan.alerts.length}(새 초안 ${plan.alerts.filter((a) => a.why === "새 초안").length}, 마감일 변경 ${plan.alerts.filter((a) => a.why === "마감일 변경").length}) · 제외 ${plan.excluded.length} · 관련 없어 빠짐 ${plan.skipped.length} · 확인 대상 ${plan.review.length} · 상세 미확인 ${plan.detailMissing.length}`);
  for (const s of plan.saved)
    console.log(`    저장 | ${s.id} | 품목 ${s.reasons.item.join(", ") || "-"} | HS ${s.reasons.hs.join(", ") || "-"} | 단어 ${s.reasons.words.join(", ") || "-"}${s.itemCheck ? " | 관련 품목 확인 필요" : ""} | ${s.title.slice(0, 80)}`);
  for (const s of plan.skipped) console.log(`    빠짐 | ${s.id} | ${s.title}`);
  const byAgency = {};
  for (const r of plan.inserts) byAgency[r.issuer || "부처 미확인"] = (byAgency[r.issuer || "부처 미확인"] ?? 0) + 1;
  console.log(`  부처별 새 줄: ${Object.entries(byAgency).map(([k, n]) => `${k} ${n}`).join(", ") || "-"}`);
  for (const r of plan.inserts)
    console.log(`    새 | ${r.doc_key} | ${r.issuer || "부처 미확인"} | 게시 ${r.published_on ?? "-"} | 의견수렴 ${r.comment_from ?? "(시작일 없음)"} ~ ${r.comment_to ?? "-"} | ${r.comment_status === "open" ? "의견수렴 중" : "마감"} | 첨부 ${r.attachments.length} | 품목 ${r.item_nos.join(",") || "-"} | [${r.matched_terms.join(", ")}] | ${r.title.slice(0, 80)}`);
  for (const u of plan.updates) console.log(`    고침 | ${u.docKey} | ${u.why.join("; ")}`);
  for (const a of plan.alerts) console.log(`    알림 후보 | ${a.docKey} | ${a.why} | ${a.title.slice(0, 80)}`);
  for (const x of plan.excluded) console.log(`    제외 | ${x.id} | ${x.why} | ${x.title.slice(0, 80)}`);
  for (const x of plan.review) console.log(`    확인 대상 | ${x.id} | ${x.why} | ${x.title.slice(0, 80)}`);
  if (write) {
    if (!db) throw new Error("DB 설정이 없어 쓸 수 없습니다.");
    if (loaded.note) throw new Error(`쓰지 않음: ${loaded.note}`);
    await V.saveDraftPlan(db, plan);
    console.log("  표에 저장했습니다.");
  } else console.log("  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
} catch (e) {
  ok = false;
  errorText = e instanceof Error ? e.message : String(e);
  console.error("실행 실패:", errorText);
  process.exitCode = 1;
}
if (write) {
  const { recordCollectionRun } = await import("@/lib/shared/collection-runs");
  await recordCollectionRun({ source: "regulation-vn-drafts", startedAt, success: ok, error: ok ? undefined : errorText.slice(0, 500), note: `${history ? "이력" : "매일"}, 요청 ${adapter.calls}번` });
}
