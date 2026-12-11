// 일본 후생노동성 "직장 화학물질 대책" 新着 감시 실행(2026-12-10, 91단계). 로직은 jp-mhlw.ts, 화면 읽기는 _adapters/overseas/jp-mhlw/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다. 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-jp-mhlw.mjs" [옵션]
// 옵션:
//   (옵션 없음)           화면 1번 + 남길 새 줄 상세 → 지난 상태(실행 기록 note)와 비교. 기본은 dry-run(표·실행 기록에 쓰지 않음).
//   --save-dir=<폴더>      받은 화면을 저장소 밖 폴더에 저장(다음에는 --sample-dir 로 요청 0번)
//   --sample-dir=<폴더>    받아 둔 화면으로(anzen.html, detail-*.html). 요청 0번.
//   --baseline            (운영 1회) 지난 상태가 있어도 첫 실행처럼 남길 줄을 "기준 등록"(알림 없음)으로. 이미 저장한 줄은 건너뜀. --write 와 같이.
//   --write               바뀐 줄을 표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만). 첫 실행은 상태 + 날짜를 읽은 남길 줄만 기준 등록.

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const sampleDir = valueOf("--sample-dir");
const saveDir = valueOf("--save-dir");
if (write && sampleDir) {
  console.error("--write 는 --sample-dir 과 같이 쓰지 않습니다.");
  process.exit(2);
}
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  console.error("DB 설정이 없어 품목 목록·지난 상태를 읽을 수 없습니다.");
  process.exit(2);
}

const { createMhlwReal, createMhlwSample } = await import("../_adapters/overseas/jp-mhlw/index.ts");
const M = await import("./jp-mhlw.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

let adapter;
if (sampleDir) {
  const files = fs.readdirSync(sampleDir);
  adapter = createMhlwSample({ page: fs.readFileSync(path.join(sampleDir, "anzen.html"), "utf8"), details: Object.fromEntries(files.filter((f) => f.startsWith("detail-")).map((f) => [f, fs.readFileSync(path.join(sampleDir, f), "utf8")])) });
}
else {
  if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
  adapter = createMhlwReal(saveDir ? { onPage: (name, html) => fs.writeFileSync(path.join(saveDir, name), html) } : {});
}

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 일본 후생노동성 직장 화학물질 대책 (${sampleDir ? "받아 둔 화면" : "실제 사이트"}, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"})`);
const r = await M.runMhlwCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  forceBaseline: has("--baseline"),
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: M.MHLW_RUN_SOURCE, ...x }) : undefined,
});
if (r.plan?.baseline) console.log("  지난 상태가 없어 이번은 상태 + 날짜를 읽은 남길 줄만 기준 등록(알림 없음).");
for (const k of r.plan?.kept ?? []) console.log(`    저장 | ${k.kind} | ${k.date ?? "-"} | ${k.why} | ${k.title.slice(0, 80)}`);
for (const s of r.plan?.skipped ?? []) console.log(`    안 남김 | ${s.slice(0, 100)}`);
for (const d of r.plan?.docs ?? []) if (d.summary) console.log(`      상세 | ${d.title.slice(0, 30)} | ${d.summary.replaceAll("\n", " / ")}`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
