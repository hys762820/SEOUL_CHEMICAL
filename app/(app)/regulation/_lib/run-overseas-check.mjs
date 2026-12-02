// 해외 규제 확인: 해외 9곳에서 우리 품목 관련 규제·법령 문서를 찾아 regulation_overseas_docs 와 비교·저장한다.
// 한국 쪽 run-regulation-check.mjs 와 따로 돈다(시간이 길어 따로 예약 실행할 수 있게. 예약 경로는 PR에 요청).
// 실제 로직은 overseas-check.ts 의 runOverseasCheck.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" [옵션]
// 옵션:
//   --dry-run          찾고 표와 비교만 한다. 표와 collection_runs 에 쓰지 않는다(표는 읽기만).
//   --source=us-fr,jp-egov   이 사이트만(cn-gov, cn-mem, vn-vanban, jp-egov, au-frl, us-fr, uk-leg, at-ris, se-riksdag)
//   --item=19,2        이 품목만(--dry-run 과 같이만)
//   --sample           샘플 구현(사이트에 요청하지 않음, DB 읽기·쓰기 없음)
// 결과 문서 목록은 저장소 밖 ../regulation-output/overseas_YYYYMMDD[_dryrun][_source-…][_item-…].json 에도 저장한다(원문 제목·주소만).

import "./ts-hooks.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const dryRun = has("--dry-run");
const sample = has("--sample");
const listOf = (v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);
const sources = listOf(valueOf("--source"));
const itemNos = listOf(valueOf("--item")).map(Number).filter((n) => Number.isInteger(n) && n > 0);
if (itemNos.length && !dryRun) {
  console.error("--item 은 --dry-run 과 같이 써야 합니다(일부 품목만으로 기준을 저장하지 않게).");
  process.exit(2);
}

const { SITES } = await import("../_adapters/overseas/common.ts");
const bad = sources.filter((s) => !SITES.some((x) => x.source === s));
if (bad.length) {
  console.error(`모르는 사이트: ${bad.join(", ")}. 쓸 수 있는 값: ${SITES.map((s) => s.source).join(", ")}`);
  process.exit(2);
}

const hasDb = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
const db = hasDb && !sample ? (await import("@/lib/supabase/admin")).createSupabaseAdminClient() : null;
const { loadItemList } = await import("./item-list.ts");
const items = await loadItemList(db);
const { runOverseasCheck } = await import("./overseas-check.ts");

try {
  const result = await runOverseasCheck({ dryRun, sample, db, items, sources, itemNos, log: (l) => console.log(l) });
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const outDir = path.resolve(repoRoot, "..", "regulation-output");
  await mkdir(outDir, { recursive: true });
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())
    .replaceAll("-", "");
  // 시험 옵션(--source, --item)을 쓰면 이름에 붙여 전체 실행 파일을 덮어쓰지 않는다.
  const tag = [dryRun && "dryrun", sample && "sample", sources.length && `source-${sources.join("+")}`, itemNos.length && `item-${itemNos.join("+")}`]
    .filter(Boolean)
    .join("_");
  const file = path.join(outDir, `overseas_${ymd}${tag ? `_${tag}` : ""}.json`);
  await writeFile(
    file,
    JSON.stringify(
      result.runs.map((r) => ({
        source: r.site.source,
        site: r.site.siteKo,
        calls: r.calls,
        seconds: r.seconds,
        errors: r.errors,
        newDocKeys: r.newDocs?.map((d) => d.docKey) ?? null,
        baseline: r.baseline,
        found: r.found,
      })),
      null,
      1,
    ),
  );
  console.log(`문서 목록 파일: ../regulation-output/${path.basename(file)}`);
  if (result.runs.some((r) => r.errors.length)) process.exitCode = 1;
} catch (e) {
  console.error("실행 실패:", e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
}
