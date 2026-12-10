// 일본 세관(customs.go.jp) 새 소식·특수관세·사전교시 회답 실행(2026-12-10, 88단계). 로직은 jp-customs.ts, 화면 읽기는 _adapters/overseas/jp-customs/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다. 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-jp-customs.mjs" [옵션]
// 옵션:
//   (옵션 없음)               매일: 새 소식 1 + 특수관세 2 + 사전교시(최근 45일, 검색 화면 1 + 쪽마다 1) + 걸린 새 회답 상세. 기본은 dry-run(표는 읽기만).
//   --history --since=2026-01-01   이력: 사전교시를 그날부터(약 20쪽). 기준 등록(알림 없음).
//   --save-dir=<폴더>          받은 화면을 저장소 밖 폴더에 저장(다음에는 --sample-dir 로 요청 0번)
//   --sample-dir=<폴더>        받아 둔 화면으로(news.htm, kazei.htm, chosa.htm, res-1.html …, detail-*.htm). 요청 0번.
//   --write                   표에 쓰고 collection_runs 에 기록(허락 뒤에만).

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const history = has("--history") ? { since: valueOf("--since") ?? "2026-01-01" } : undefined;
const sampleDir = valueOf("--sample-dir");
const saveDir = valueOf("--save-dir");
if (write && sampleDir) {
  console.error("--write 는 --sample-dir 과 같이 쓰지 않습니다.");
  process.exit(2);
}
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  console.error("DB 설정이 없어 품목 목록·저장된 줄을 읽을 수 없습니다.");
  process.exit(2);
}

const { createCustomsReal, createCustomsSample } = await import("../_adapters/overseas/jp-customs/index.ts");
const C = await import("./jp-customs.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

let adapter;
if (sampleDir) {
  const read = (f) => fs.readFileSync(path.join(sampleDir, f), "utf8");
  const files = fs.readdirSync(sampleDir);
  const rulingPages = files.filter((f) => /^res-\d+\.html$/.test(f)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0])).map(read);
  const details = Object.fromEntries(files.filter((f) => /^detail-/.test(f)).map((f) => [f, read(f)]));
  adapter = createCustomsSample({ news: read("news.htm"), kazei: read("kazei.htm"), chosa: read("chosa.htm"), rulingPages, details });
} else {
  if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
  adapter = createCustomsReal(saveDir ? { onPage: (name, html) => fs.writeFileSync(path.join(saveDir, name), html) } : {});
}

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 일본 세관 (${sampleDir ? "받아 둔 화면" : "실제 사이트"}, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"}) ${history ? `이력 ${history.since} 이후` : "매일"}`);
const r = await C.runCustomsCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  history,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: C.CUSTOMS_RUN_SOURCE, ...x }) : undefined,
});
const p = r.plan;
if (p) {
  for (const d of p.docs)
    console.log(`    새 줄 | ${d.doc_type} | ${d.published_on ?? "-"} | 품목 ${d.item_nos.join(",") || "-"} | [${d.matched_terms.join(", ")}] | ${d.title.slice(0, 80)}`);
  for (const m of p.measureInserts) console.log(`    특수관세 기억(새) | ${m.measure_type} | HS ${m.hs6} | ${m.measure_origin.slice(0, 50)} | ${m.rate.slice(0, 40)} | ${m.start_on ?? ""}~${m.end_on ?? ""}`);
  for (const u of p.measureUpdates.filter((x) => Object.keys(x.cols).length > 1)) console.log(`    특수관세 기억(고침) | id ${u.id} | ${Object.keys(u.cols).filter((k) => k !== "last_seen_at").join(",")}`);
}
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  표에 저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
