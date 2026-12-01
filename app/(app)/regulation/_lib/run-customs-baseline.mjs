// 관리 품목 전체를 세관장확인 API로 조회해 현재 수입요건 기준표를 저장한다.
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-customs-baseline.mjs"
// 저장 위치: 저장소 폴더 바로 위의 regulation-output/ (저장소 안에는 만들지 않는다)
//   baseline_customs_YYYYMMDD.csv (UTF-8 BOM), baseline_customs_YYYYMMDD.json
// 키는 .env.local의 REGULATION_DATA_GO_KR_KEY에서 읽고, 없으면 샘플 응답을 쓴다.

import { mkdir, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Node가 TypeScript 파일을 직접 실행할 때 확장자 없는 import("./items", "../_adapters/x")를 찾게 한다.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (e) {
      if (!specifier.startsWith(".") || /\.[a-z]+$/i.test(specifier)) throw e;
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        return nextResolve(`${specifier}/index.ts`, context);
      }
    }
  },
});

const { loadItemList } = await import("./item-list.ts");
const ITEMS = await loadItemList(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
    ? (await import("@/lib/supabase/admin")).createSupabaseAdminClient()
    : null,
); // 지금 품목 목록(기본 28종 + 추가 품목). DB 설정이 없으면 기본 28종
const { getCustomsRequirementsAdapter } = await import("../_adapters/customs-requirements/index.ts");
const { buildCustomsBaseline, toCsv } = await import("./customs-baseline.ts");

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const outDir = path.resolve(repoRoot, "..", "regulation-output");

const now = new Date();
const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
}).format(now).replaceAll("-", "");

const adapter = getCustomsRequirementsAdapter();
console.log(adapter.source === "real" ? "[실제 API]" : "[샘플] REGULATION_DATA_GO_KR_KEY 없음");

const baseline = await buildCustomsBaseline({
  adapter,
  items: ITEMS,
  delayMs: 300,
  onCode: (code, i, total) => process.stderr.write(`\r조회 중 ${i + 1}/${total} ${code}`),
});
process.stderr.write("\r" + " ".repeat(40) + "\r");

await mkdir(outDir, { recursive: true });
const base = path.join(outDir, `baseline_customs_${ymd}`);
await writeFile(`${base}.csv`, toCsv(baseline.rows), "utf8");
await writeFile(
  `${base}.json`,
  JSON.stringify(
    {
      generatedAt: now.toISOString(),
      source: baseline.source,
      queriedCodeCount: baseline.queriedCodeCount,
      codesWithRequirements: baseline.codesWithRequirements,
      rows: baseline.rows,
      failures: baseline.failures,
    },
    null,
    2,
  ) + "\n",
  "utf8",
);

console.log("\n번호 | 품명 | 코드 | 건수 | 법령");
for (const s of baseline.codeSummaries) {
  console.log(`${s.no} | ${s.nameKo} | ${s.hsCode} | ${s.count} | ${s.lawNames.join(", ") || "없음"}`);
}

if (baseline.failures.length > 0) {
  console.log("\n실패한 코드");
  for (const f of baseline.failures) {
    const names = f.items.map((it) => `${it.no}. ${it.nameKo}`).join(", ");
    console.log(`${f.hsCode} (${names}): ${f.error}`);
  }
}

console.log(`\n저장: ${base}.csv`);
console.log(`저장: ${base}.json`);
console.log(
  `조회한 코드 ${baseline.queriedCodeCount}개 / 요건 있는 코드 ${baseline.codesWithRequirements}개 / 실패 ${baseline.failures.length}개`,
);
if (baseline.failures.length > 0) process.exitCode = 1;
