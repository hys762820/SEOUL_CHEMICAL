// 대만 經濟部國際貿易署 공고 감시 실행(2026-12-10, 93단계). 로직은 tw-trade.ts, 화면 읽기는 _adapters/overseas/tw-trade/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다(매일·첫 실행). 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-tw-trade.mjs" [옵션]
// 옵션:
//   (옵션 없음)                       RSS 1번 → 지난 상태(실행 기록 note)와 비교, 처음 보는 규정·통제·반덤핑 공고만 상세. 기본은 dry-run(표·실행 기록에 쓰지 않음).
//   --baseline [--since=2026-01-01]   (이력·운영 1회) 목록 데이터를 since~오늘 쪽마다 읽어 남길 줄을 "기준 등록"(알림 없음)으로. 이미 저장한 줄은 건너뜀.
//   --save-dir=<폴더>                  받은 목록(公示送達 뺀 줄)·상세·明細表 CCC 번호를 저장소 밖 폴더에 저장
//   --write                           표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만).
// 公示送達은 어댑터가 읽자마자 버려 여기에도 나오지 않는다.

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

const { createTwTradeReal } = await import("../_adapters/overseas/tw-trade/index.ts");
const T = await import("./tw-trade.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
const adapter = createTwTradeReal(saveDir ? { onPage: (name, data) => fs.writeFileSync(path.join(saveDir, name), data) } : {});

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 대만 국제무역서 공고 (실제 사이트, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"})`);
const r = await T.runTwTradeCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  baseline,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: T.TW_TRADE_RUN_SOURCE, ...x }) : undefined,
});
for (const d of r.plan?.docs ?? [])
  console.log(`    저장 | ${d.published_on} | ${d.doc_type} | ${d.title} | 품목 ${d.item_nos.join(",")} | [${d.matched_terms.join(", ")}]\n      ${d.summary.replace(/\n/g, " / ")}`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
