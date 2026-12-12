// 일본 NITE-CHRIP 업데이트 이력 감시 실행(2026-12-10, 92단계). 로직은 jp-nite.ts, 화면·별지 읽기는 _adapters/overseas/jp-nite/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다(매일·첫 실행). 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-jp-nite.mjs" [옵션]
// 옵션:
//   (옵션 없음)               업데이트 이력 1번 → 지난 상태(실행 기록 note)와 비교, 새 회차만 별지 1번. 기본은 dry-run(표·실행 기록에 쓰지 않음).
//   --baseline [--since=2026-01-01]   (이력·운영 1회) since 이후 별지 있는 회차를 모두 받아 우리 품목 줄을 "기준 등록"(알림 없음)으로. 이미 저장한 줄은 건너뜀.
//   --save-dir=<폴더>          받은 화면·별지를 저장소 밖 폴더에 저장(다음에는 --sample-dir 로 요청 0번)
//   --sample-dir=<폴더>        받아 둔 화면·별지로(update.html, CHRIPver*sub.xlsx). 요청 0번.
//   --write                   표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만).
// CAS 번호는 화면·실행 기록에 찍지 않는다(이용조건).

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const sampleDir = valueOf("--sample-dir");
const saveDir = valueOf("--save-dir");
const baseline = has("--baseline") ? { since: valueOf("--since") ?? "2026-01-01" } : undefined;
if (write && sampleDir) {
  console.error("--write 는 --sample-dir 과 같이 쓰지 않습니다.");
  process.exit(2);
}
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  console.error("DB 설정이 없어 품목 목록·지난 상태를 읽을 수 없습니다.");
  process.exit(2);
}

const { createNiteReal, createNiteSample } = await import("../_adapters/overseas/jp-nite/index.ts");
const N = await import("./jp-nite.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

let adapter;
if (sampleDir) {
  const files = fs.readdirSync(sampleDir);
  adapter = createNiteSample({
    history: fs.readFileSync(path.join(sampleDir, "update.html"), "utf8"),
    subs: Object.fromEntries(files.filter((f) => /\.xlsx$/i.test(f)).map((f) => [f, new Uint8Array(fs.readFileSync(path.join(sampleDir, f)))])),
  });
} else {
  if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
  adapter = createNiteReal(saveDir ? { onPage: (name, data) => fs.writeFileSync(path.join(saveDir, name), data) } : {});
}

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 일본 NITE-CHRIP 업데이트 이력 (${sampleDir ? "받아 둔 화면" : "실제 사이트"}, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"})`);
const r = await N.runNiteCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  baseline,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: N.NITE_RUN_SOURCE, ...x }) : undefined,
});
for (const d of r.plan?.docs ?? []) console.log(`    저장 | ${d.published_on} | ${d.doc_type} | ${d.title} | 품목 ${d.item_nos.join(",")} | [${d.matched_terms.join(", ")}]`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
