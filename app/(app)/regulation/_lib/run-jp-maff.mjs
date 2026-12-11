// 일본 농림수산성 비료 고시·통지 목록 감시 실행(2026-12-10, 90단계). 로직은 jp-maff.ts, 화면 읽기는 _adapters/overseas/jp-maff/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다. 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-jp-maff.mjs" [옵션]
// 옵션:
//   (옵션 없음)           목록 1번 → 지난 상태(실행 기록 note)와 비교. 기본은 dry-run(표·실행 기록에 쓰지 않음).
//   --save-dir=<폴더>      받은 화면을 저장소 밖 폴더에 저장(다음에는 --sample-dir 로 요청 0번)
//   --sample-dir=<폴더>    받아 둔 화면으로(kokuji.html). 요청 0번.
//   --write               바뀐 줄을 표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만). 첫 실행은 기준(상태)만.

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

const { createMaffReal, createMaffSample } = await import("../_adapters/overseas/jp-maff/index.ts");
const M = await import("./jp-maff.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

let adapter;
if (sampleDir) adapter = createMaffSample(fs.readFileSync(path.join(sampleDir, "kokuji.html"), "utf8"));
else {
  if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
  adapter = createMaffReal(saveDir ? { onPage: (name, html) => fs.writeFileSync(path.join(saveDir, name), html) } : {});
}

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 일본 농림수산성 비료 고시 (${sampleDir ? "받아 둔 화면" : "실제 사이트"}, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"})`);
const r = await M.runMaffCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: M.MAFF_RUN_SOURCE, ...x }) : undefined,
});
const nameOf = new Map(items.map((i) => [i.no, `${i.no}. ${i.nameKo}`]));
console.log(`  관련 품목(비료): ${M.fertItemNos(items).map((n) => nameOf.get(n)).join(", ")}`);
if (r.plan?.baseline) console.log("  지난 상태가 없어 이번은 기준(상태)만 남깁니다(줄 없음).");
for (const c of r.plan?.changes ?? []) console.log(`    바뀐 줄 | ${c.kind} | ${c.what || "-"} | ${c.title.slice(0, 80)}`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
