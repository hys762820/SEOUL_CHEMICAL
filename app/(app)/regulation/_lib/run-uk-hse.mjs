// 영국 HSE 화학물질 목록 갱신 감시 실행(2026-12-10, 99단계). 로직은 uk-hse.ts, 읽기는 _adapters/overseas/uk-hse/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 매일 부른다. 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-uk-hse.mjs" [옵션]
// 옵션:
//   (옵션 없음)          목록 화면 4번(2.5초 간격). 지난 상태와 비교해 바뀐 목록만 줄. 기본은 dry-run.
//   --baseline           (운영 1회) 꼬리말 날짜가 올해인 목록만 "기준 등록" 줄(알림 없음) + 지금 날짜·지문 기억.
//   --save-dir=<폴더>     받은 화면 HTML 을 저장소 밖 폴더에 저장(확인용)
//   --write              표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만).
// 엑셀·/data·/search 는 부르지 않는다(robots.txt).

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const saveDir = valueOf("--save-dir");
const baseline = has("--baseline");
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  console.error("DB 설정이 없어 품목 목록·지난 상태를 읽을 수 없습니다.");
  process.exit(2);
}

const { createHseReal } = await import("../_adapters/overseas/uk-hse/index.ts");
const T = await import("./uk-hse.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
const adapter = createHseReal(saveDir ? { onPage: (name, html) => fs.writeFileSync(path.join(saveDir, name), html) } : {});

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 영국 HSE 화학물질 목록 (실제 사이트, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"}${baseline ? ", 기준 등록" : ""})`);
const r = await T.runHseCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  baseline,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: T.UK_HSE_RUN_SOURCE, ...x }) : undefined,
});
for (const l of r.plan?.lists ?? []) console.log(`    목록 | ${l.name} | 화면 수정일 ${l.date ?? "-"} | ${l.status}`);
for (const d of r.plan?.docs ?? [])
  console.log(`    저장 | ${d.published_on} | ${d.doc_type} | ${d.title} | 품목 ${d.item_nos.join(",") || "-"} | [${d.matched_terms.join(", ")}]\n      ${d.summary.replace(/\n/g, "\n      ")}`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
