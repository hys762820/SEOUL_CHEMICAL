// 호주·뉴질랜드 식품기준청(FSANZ) 감시 실행(2026-12-10, 102단계). 로직은 au-fsanz.ts, 읽기는 _adapters/overseas/au-fsanz/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 매일 부른다. 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-au-fsanz.mjs" [옵션]
// 옵션:
//   (옵션 없음)                RSS 4번(지난 ETag·Last-Modified 로 조건부 요청, 2.5초 간격). 지난 상태와 비교해 새 글 중 우리 품목만 줄. 기본은 dry-run.
//   --baseline [--since=날짜]   (운영 1회) 조건부 없이 4개를 받아 지금 상태 기억. --since 가 있으면 그 날 이후 게시 글을 "기준 등록" 줄(알림 없음)로.
//   --save-dir=<폴더>           받은 RSS 를 저장소 밖 폴더에 저장(확인용)
//   --write                    표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만).
// 상세·의견 수렴 화면은 부르지 않는다. 직원·업체 이름은 저장하지 않는다.

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const saveDir = valueOf("--save-dir");
const baseline = has("--baseline");
const since = valueOf("--since") ?? null;
if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
  console.error("--since 는 YYYY-MM-DD 모양으로 주세요.");
  process.exit(2);
}
if (since && !baseline) {
  console.error("--since 는 --baseline 과 같이 씁니다.");
  process.exit(2);
}
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  console.error("DB 설정이 없어 품목 목록·지난 상태를 읽을 수 없습니다.");
  process.exit(2);
}

const { createFsanzReal } = await import("../_adapters/overseas/au-fsanz/index.ts");
const T = await import("./au-fsanz.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
const adapter = createFsanzReal(saveDir ? { onPage: (name, xml) => fs.writeFileSync(path.join(saveDir, name), xml) } : {});

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 호주·뉴질랜드 식품기준청 (실제 사이트, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"}${baseline ? `, 기준 등록${since ? ` ${since} 이후` : ""}` : ""})`);
const r = await T.runFsanzCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  baseline,
  since,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: T.FSANZ_RUN_SOURCE, ...x }) : undefined,
});
for (const f of r.plan?.feeds ?? []) console.log(`    RSS | ${f.key} | ${f.status}`);
for (const [num, h] of Object.entries(r.plan?.state.hits ?? {})) console.log(`    걸린 번호 | ${num} | 품목 ${h.items.join(",")} | ${h.terms.join(", ")}`);
for (const d of r.plan?.docs ?? [])
  console.log(`    저장 | ${d.published_on ?? "-"} | ${d.doc_type} | ${d.title} | 품목 ${d.item_nos.join(",")} | [${d.matched_terms.join(", ")}]\n      ${d.summary.replace(/\n/g, "\n      ")}`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
