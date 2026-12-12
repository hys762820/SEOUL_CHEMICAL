// 대만 財政部關務署 감시 실행(2026-12-10, 94단계). 로직은 tw-customs.ts, 화면 읽기는 _adapters/overseas/tw-customs/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다(매일·첫 실행). 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-tw-customs.mjs" [옵션]
// 옵션:
//   (옵션 없음)                       반덤핑 목차 1번(+표 날짜가 바뀌었으면 표 4개) + 업무 공고 1쪽 + 규칙 회신 1쪽. 기본은 dry-run(표·실행 기록에 쓰지 않음).
//   --baseline [--since=2026-01-01]   (이력·운영 1회) 반덤핑 표 4개 기억 + 업무 공고를 품목 번체 이름으로 제목 검색 + 회신 1쪽 → "기준 등록"(알림 없음).
//   --save-dir=<폴더>                  거른 뒤의 값(JSON)만 저장소 밖 폴더에 저장(원문 HTML·개인·회사 처분 제목은 저장하지 않음)
//   --write                           표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만).
// 개인·회사 처분 제목은 어댑터가 읽자마자 버려 여기에도 나오지 않는다. 화면에는 저장할 줄만 찍는다.

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const saveDir = valueOf("--save-dir");
const baseline = has("--baseline") ? { since: valueOf("--since") ?? "2026-01-01" } : undefined;
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  console.error("DB 설정이 없어 품목 목록·지난 상태를 읽을 수 없습니다.");
  process.exit(2);
}

const { createTwCustomsReal } = await import("../_adapters/overseas/tw-customs/index.ts");
const T = await import("./tw-customs.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
const adapter = createTwCustomsReal(saveDir ? { onPage: (name, data) => fs.writeFileSync(path.join(saveDir, name), data) } : {});

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 대만 關務署 (실제 사이트, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"})`);
const r = await T.runTwCustomsCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  baseline,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: T.TWC_RUN_SOURCE, ...x }) : undefined,
});
for (const d of r.plan?.docs ?? [])
  console.log(`    저장 | ${d.published_on} | ${d.doc_type} | ${d.title} | 품목 ${d.item_nos.join(",") || "-"} | [${d.matched_terms.join(", ")}]\n      ${d.summary.replace(/\n/g, " / ")}`);
for (const m of r.plan?.measureInserts ?? []) console.log(`    기억 | ${m.measure_type} | ${m.measure_origin} | ${m.origin} | HS6 ${m.hs6} | ${m.rate} | ${m.start_on ?? ""}~${m.end_on ?? ""}`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
