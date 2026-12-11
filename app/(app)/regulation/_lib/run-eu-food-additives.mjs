// EU 식품첨가물 DB 감시 실행(2026-12-10, 98단계). 로직은 eu-food-additives.ts, 읽기는 _adapters/overseas/eu-food-additives/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다(매일·첫 실행). 이 파일은 손으로 돌리는 dry-run·기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-eu-food-additives.mjs" [옵션]
// 옵션:
//   (옵션 없음)                       받는 날(월요일·지난번 받은 지 7일·실패 다음 날)이면 전체 목록 1요청(12.6MB, 약 30초) + 분류 이름 1요청. 기본은 dry-run.
//   --baseline                        (운영 1회) 요일과 상관없이 받아 지금 사용 조건만 기억(줄 없음, 알림 없음). DB 에 예전 값이 없어 이력은 없다.
//   --save-dir=<폴더>                  읽은 값(JSON)만 저장소 밖 폴더에 저장(원문 HTML 은 저장하지 않음)
//   --write                           표에 쓰고 실행 기록(상태 포함)을 남긴다(허락 뒤에만).
// 화면에는 기억할 E번호·그룹과 저장할 줄만 찍는다. 원문 12.6MB 는 저장하지 않는다(--save-dir 에는 펼친 값 JSON 만).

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

const { createEufaReal } = await import("../_adapters/overseas/eu-food-additives/index.ts");
const T = await import("./eu-food-additives.ts");
const { loadItemList } = await import("./item-list.ts");
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();
const items = await loadItemList(db);

if (saveDir) fs.mkdirSync(saveDir, { recursive: true });
const adapter = createEufaReal(saveDir ? { onPage: (name, data) => fs.writeFileSync(path.join(saveDir, name), data) } : {});

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== EU 식품첨가물 DB (실제 사이트, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"})`);
const r = await T.runEufaCheck({
  db,
  adapter,
  items,
  dryRun: !write,
  baseline,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: T.EUFA_RUN_SOURCE, ...x }) : undefined,
});
for (const t of r.plan?.tracked ?? []) console.log(`    기억 | ${t.kind === "group" ? "그룹" : "E번호"} | ${t.label} | 품목 ${t.itemNos.join(",")} | 식품 분류 ${t.categories} | 조건 ${t.lines.length}`);
const { displayLine } = await import("../_adapters/overseas/eu-food-additives/parse.ts");
const named = Object.keys(r.cats).length;
console.log(`    분류 이름: 우리 조건에 나오는 분류 ${named}개 이름 기억`);
// 화면 예시: 조건 줄(분류 이름 넣은 것) 앞 몇 줄
for (const t of (r.plan?.tracked ?? []).slice(0, 3)) console.log(`    화면 예시 | ${t.label} | ${displayLine(t.lines[0] ?? "", r.cats)}`);
// 기억할 줄(regulation_overseas_measures): '현재 적용 규제'에 보일 글
const hsKey = (i) => String(i.hs6 ?? "").replace(/\D/g, "");
const nameOf = new Map(items.map((i) => [hsKey(i), items.filter((j) => hsKey(j) === hsKey(i)).map((j) => j.no).join(",")]));
for (const m of r.plan?.measureInserts ?? []) console.log(`    기억 줄 | HS ${m.hs6}(품목 ${nameOf.get(m.hs6) ?? "?"}) | ${m.measure_type} | ${m.measure_name} | ${m.goods_desc}`);
for (const u of r.plan?.measureUpdates ?? []) console.log(`    기억 고침 | id ${u.id} | ${JSON.stringify(u.cols)}`);
for (const d of r.plan?.docs ?? [])
  console.log(`    저장 | ${d.published_on} | ${d.doc_type} | ${d.title} | 품목 ${d.item_nos.join(",") || "-"} | [${d.matched_terms.join(", ")}]\n      ${d.summary.replace(/\n/g, " / ")}`);
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? (r.skipped ? "  저장하지 못했습니다(migration 전)." : "  저장했습니다.") : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
