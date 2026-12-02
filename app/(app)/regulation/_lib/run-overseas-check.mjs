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
//   --backfill-effective  이미 저장한 줄의 시행일 채우기(시행일이 빈 줄만, 일본·미국·영국·호주). --dry-run 이면 묻기만 하고 쓰지 않는다.
//                         --source= 로 사이트를 줄일 수 있다. 해외 확인(새 문서 찾기)은 하지 않는다.
//   --translate-titles    번역이 빈 줄의 제목 한국어 번역(Claude API, 키 ANTHROPIC_API_KEY, 하루 상한 REGULATION_TRANSLATE_DAILY_LIMIT 기본 200).
//                         --dry-run 이면 API 를 부르지 않고 대상 수·예상 요청 수만 보여 준다. 해외 확인은 하지 않는다.
//   (옵션 없이 실행하면 해외 확인 끝에 번역이 빈 문서만 번역한다. 키가 없으면 하지 않는다.)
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
// --translate-titles: 번역이 빈 줄의 제목 번역(하루 상한 안에서). --dry-run 이면 API 를 부르지 않고 대상 수·예상 요청 수만. 해외 확인은 하지 않는다.
if (has("--translate-titles")) {
  if (!db) {
    console.error("--translate-titles 는 DB 설정이 있어야 합니다(--sample 과 같이 쓸 수 없음).");
    process.exit(2);
  }
  const { translateOverseasTitles } = await import("./overseas-translate.ts");
  try {
    const r = await translateOverseasTitles({ db, dryRun, log: (l) => console.log(l) });
    if (dryRun) {
      console.log(`== dry-run: 대상 ${r.targets}건, 예상 요청 ${r.requests}번. API 를 부르지 않았고 표에 쓰지 않았습니다.`);
    } else {
      for (const [s, v] of Object.entries(r.perSite)) console.log(`  ${s}: 번역 ${v.translated}건, 실패 ${v.failed}건`);
      for (const x of r.samples) console.log(`  예: [${x.source}] ${x.title} → ${x.titleKo}`);
      if (r.failed) process.exitCode = 1;
    }
  } catch (e) {
    console.error("실행 실패:", e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  }
  process.exit();
}

// --backfill-effective: 이미 저장한 줄의 시행일 채우기(시행일이 빈 줄만, 일본·미국·영국·호주만). 해외 확인은 하지 않는다.
if (has("--backfill-effective")) {
  if (!db) {
    console.error("--backfill-effective 는 DB 설정이 있어야 합니다(--sample 과 같이 쓸 수 없음).");
    process.exit(2);
  }
  const { backfillEffective, EFFECTIVE_SOURCES } = await import("./overseas-check.ts");
  console.log(`== 시행일 채우기 (${dryRun ? "dry-run: 묻기만 하고 표에 쓰지 않음" : "표에 씀"}) 대상 사이트: ${EFFECTIVE_SOURCES.filter((s) => !sources.length || sources.includes(s)).join(", ")}`);
  const t0 = Date.now();
  try {
    const res = await backfillEffective({ db, dryRun, sources, log: (l) => console.log(l) });
    const sum = (k) => res.reduce((n, r) => n + r[k], 0);
    console.log(`== 합계: 빈 줄 ${sum("target")}건 → 시행일 찾음 ${sum("filled")}건, 사이트에 시행일 없음 ${sum("noDate")}건, 실패 ${sum("failed")}건 / 호출 ${sum("calls")}번, ${Math.round((Date.now() - t0) / 100) / 10}초`);
    console.log(dryRun ? "dry-run 이라 표에 쓰지 않았습니다." : "표 regulation_overseas_docs 의 effective_on 을 고쳤습니다.");
    if (sum("failed")) process.exitCode = 1;
  } catch (e) {
    console.error("실행 실패:", e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  }
  process.exit();
}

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
