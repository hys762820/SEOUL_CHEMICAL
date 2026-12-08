// 관리 품목 28종의 CAS로 A·B·C·D·E API를 조회해 화학물질 규제 기준표를 저장한다.
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-chem-baseline.mjs"
// 저장 위치: 저장소 폴더 바로 위의 regulation-output/ (저장소 안에는 만들지 않는다)
//   baseline_chem_YYYYMMDD.csv (UTF-8 BOM), baseline_chem_YYYYMMDD.json
// 키는 .env.local의 REGULATION_DATA_GO_KR_KEY에서 읽고, 없으면 샘플 응답을 쓴다.

import "./ts-hooks.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { loadItemList } = await import("./item-list.ts");
const ITEMS = await loadItemList(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
    ? (await import("@/lib/supabase/admin")).createSupabaseAdminClient()
    : null,
); // 지금 품목 목록(기본 28종 + 추가 품목). DB 설정이 없으면 기본 28종
const { getKecoChemicalsAdapter } = await import("../_adapters/keco-chemicals/index.ts");
const { getKoshaMsdsAdapter } = await import("../_adapters/kosha-msds/index.ts");
const { getNfaHazmatAdapter } = await import("../_adapters/nfa-hazmat/index.ts");
const { getKecoGhsAdapter } = await import("../_adapters/keco-ghs/index.ts");
const { getMofImdgAdapter } = await import("../_adapters/mof-imdg/index.ts");
const { buildChemBaseline, toChemCsv } = await import("./chem-baseline.ts");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const outDir = path.resolve(repoRoot, "..", "regulation-output");

const now = new Date();
const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
}).format(now).replaceAll("-", "");

const adapters = {
  A: getKecoChemicalsAdapter(),
  B: getKoshaMsdsAdapter(),
  C: getNfaHazmatAdapter(),
  D: getKecoGhsAdapter(), // 유독물 GHS(42단계)
  E: getMofImdgAdapter(), // 해상 위험물 IMDG(42단계)
};
console.log(adapters.A.source === "real" ? "[실제 API]" : "[샘플] REGULATION_DATA_GO_KR_KEY 없음");

const baseline = await buildChemBaseline({
  adapters,
  items: ITEMS,
  delayMs: 300,
  onLookup: (item, source, i, total) =>
    process.stderr.write(`\r조회 중 ${i + 1}/${total} ${item.no}. ${item.nameKo} ${source}      `),
});
process.stderr.write("\r" + " ".repeat(60) + "\r");

await mkdir(outDir, { recursive: true });
const base = path.join(outDir, `baseline_chem_${ymd}`);
await writeFile(`${base}.csv`, toChemCsv(baseline.rows), "utf8");
await writeFile(
  `${base}.json`,
  JSON.stringify(
    {
      generatedAt: now.toISOString(),
      source: adapters.A.source,
      lookupCount: baseline.lookupCount,
      rows: baseline.rows,
      failures: baseline.failures,
      summaries: baseline.summaries,
    },
    null,
    2,
  ) + "\n",
  "utf8",
);

console.log("\n번호 | 품명 | CAS | A 결과 | B 결과 | C 결과");
for (const s of baseline.summaries) {
  console.log(`${s.no} | ${s.nameKo} | ${s.cas} | ${s.A} | ${s.B} | ${s.C}`);
}

if (baseline.failures.length > 0) {
  console.log("\n실패");
  for (const f of baseline.failures) console.log(`${f.no}. ${f.nameKo} ${f.source}: ${f.error}`);
}

console.log(`\n저장: ${base}.csv`);
console.log(`저장: ${base}.json`);
console.log(`조회 ${baseline.lookupCount} / 실패 ${baseline.failures.length}`);
if (baseline.failures.length > 0) process.exitCode = 1;
