// 해외 규제 확인: 해외 9곳에서 우리 품목 관련 규제·법령 문서를 찾아 regulation_overseas_docs 와 비교·저장한다.
// 한국 쪽 run-regulation-check.mjs 와 따로 돈다(시간이 길어 따로 예약 실행할 수 있게. 예약 경로는 PR에 요청).
// 실제 로직은 overseas-check.ts 의 runOverseasCheck.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-overseas-check.mjs" [옵션]
// 옵션:
//   (옵션 없음)        매일 실행: 오늘부터 30일 전(서울) 이후 문서를 찾아 표와 비교·저장한다.
//   --load-history --since=2026-01-01   올해 이력 불러오기(PC에서 한 번): since 이후 문서 전부. 새 줄의 처음 본 날 = 공포일 09:00(서울),
//                      이미 있던 줄 중 걸린 줄은 같은 규칙으로 고치고, 걸리지 않은 줄은 끈다(is_active=false). 제목 번역은 하지 않는다.
//                      오스트리아는 현지 밤(20:00~05:00), 호주는 현지 08:00~20:00(UTC+10) 밖에서만. 아니면 그 사이트만 건너뛰고 알린다.
//                      호주만 따로: --load-history --since=2026-01-01 --source=au-frl (서울 19:00~07:00)
//   --recheck-body     중국 2곳: 본문 확인 기억(regulation_overseas_body_checks)을 무시하고 본문을 다시 받는다(품목 이름·규제 단어를 바꿨을 때).
//                      매일 실행(30일)이나 --load-history 와 같이 쓴다. --source=cn-gov,cn-mem, --dry-run 과 같이 쓸 수 있다.
//   --dry-run          찾고 표와 비교만 한다. 표와 collection_runs 에 쓰지 않는다(표는 읽기만). --load-history 와 같이 쓰면 건수만 보여 준다.
//   --source=us-fr,jp-egov   이 사이트만(cn-gov, cn-mem, vn-vanban, jp-egov, au-frl, us-fr, uk-leg, at-ris, se-riksdag, in-dcpc, eu-cellar, ca-justice, kr-kotra-cn, kr-kotra-jp, tw-moj, eu-a2m, us-itc, uk-govuk, in-egazette)
//                      eu-a2m(EU 수입 조치, 44단계): 갱신 시각 1번 → 같으면 끝, 다르면 28 HS6 × CN·IN·VN 84번 + CELEX 확인 1번. 올해 이력 없음
//                      us-itc(미국 무역위원회 조사, 46단계): HEAD 1번 → Last-Modified 가 같으면 끝, 다르면 파일 1번(약 37MB, 10초 간격). 올해 이력 없음
//                      uk-govuk(영국 정부 안내, 46단계): 품목 이름마다 1번(하루 약 32번, 1초 간격). 올해 이력: --load-history --since=2026-01-01 --source=uk-govuk
//                      in-egazette(인도 관보, 48단계): 매일 최근 특별호 목록(약 7번, 2.5초 간격, 지난 성공 날 하루 전부터). 올해 이력: --load-history --since=2026-01-01 --source=in-egazette(4개 부처 × 달 검색, 약 100번)
//                      in-bis(인도 표준국, 86단계): 매일 Scheme-I 표 1번(약 1.7MB) + Upcoming QCO 표 1번. 연도와 상관없이 표 전부를 기준으로(화학부 목록과 같음), 화학부 줄과 같은 명령이면 한 줄(india-bis.ts)
//                      vn-congbao(베트남 정부 전자관보, 63단계): 매일 RSS 1번(최근 50건). 올해 이력: --load-history --since=2026-01-01 --source=vn-congbao(목록 약 245쪽, 2초 간격)
//                      KOTRA 동향(kr-kotra-cn 중국 32단계, kr-kotra-jp 일본 33단계) 지난 글 전부: --load-history --since=2021-01-01 --source=kr-kotra-jp
//   --item=19,2        이 품목만(--dry-run 과 같이, 또는 --load-history 와 같이).
//                      --load-history --since=2026-01-01 --item=29: 추가한 품목 하나의 올해 이력만 불러온다(2026-12-04).
//                      다른 품목의 줄은 끄지 않고, 이미 있는 줄에 걸리면 관련 품목을 합친다. 사이트별 시간 조건·요청 간격은 같다.
//   --sample           샘플 구현(사이트에 요청하지 않음, DB 읽기·쓰기 없음)
//   --backfill-effective  이미 저장한 켜진 줄의 시행일 채우기(시행일이 빈 줄, 일본·미국·영국·호주·오스트리아·스웨덴·베트남. 스웨덴은 켜진 줄 전부).
//                         --dry-run 이면 묻지 않고 대상·예상 요청 수만, --preview 면 묻고 바뀔 값만 보여 준다(쓰지 않음).
//                         --source= 로 사이트를 줄일 수 있다. 해외 확인(새 문서 찾기)은 하지 않는다.
//   --translate-titles    번역이 빈 줄의 제목 한국어 번역(Claude API, 키 ANTHROPIC_API_KEY, 하루 상한 REGULATION_TRANSLATE_DAILY_LIMIT 기본 200).
//                         --dry-run 이면 API 를 부르지 않고 대상 수·예상 요청 수만 보여 준다. 해외 확인은 하지 않는다.
//                         --limit=N 이면 이번에 많아야 N건(하루 상한이 더 작으면 하루 상한).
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
const loadHistory = has("--load-history");
const recheckBody = has("--recheck-body");
const since = valueOf("--since");
if (since !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(Date.parse(since)))) {
  console.error("--since 는 YYYY-MM-DD 모양이어야 합니다(예: --since=2026-01-01).");
  process.exit(2);
}
if (loadHistory !== (since !== undefined)) {
  console.error("--load-history 와 --since=YYYY-MM-DD 는 같이 써야 합니다(매일 실행은 둘 다 없이 30일).");
  process.exit(2);
}
const limitArg = valueOf("--limit");
const maxCount = limitArg === undefined ? undefined : Number(limitArg);
if (maxCount !== undefined && !(Number.isInteger(maxCount) && maxCount > 0)) {
  console.error("--limit 은 1 이상 정수여야 합니다(예: --limit=150).");
  process.exit(2);
}
if (maxCount !== undefined && !has("--translate-titles")) {
  console.error("--limit 은 --translate-titles 와 같이만 씁니다.");
  process.exit(2);
}
if (itemNos.length && !dryRun && !loadHistory) {
  console.error("--item 은 --dry-run 이나 --load-history 와 같이 써야 합니다(매일 실행을 일부 품목만으로 저장하지 않게).");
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
    const r = await translateOverseasTitles({ db, dryRun, maxCount, log: (l) => console.log(l) });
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

// --backfill-effective: 이미 저장한 켜진 줄의 시행일 채우기(일본·미국·영국·호주·오스트리아·스웨덴·베트남 법령문서·베트남 전자관보). 해외 확인은 하지 않는다.
//   베트남 전자관보(--source=vn-congbao, 2026-12-10 9단계): 문서마다 묻지 않고 게재 문서 목록 쪽을 1쪽부터 읽어 문서 ID 로만 맞춘다(상세·PDF 요청 없음).
//   대상(켜진 줄 중 시행일이 빈 줄)이 0줄이면 목록을 묻지 않는다. 발행일 충돌·같은 ID 시행일이 서로 다른 줄은 건너뛰고 알린다. 기존 시행일은 덮지 않는다.
//   --dry-run: 사이트에 묻지 않고 대상 수·예상 요청 수·시간만. --preview: 묻고 바뀔 값을 전·후로 보여 주되 쓰지 않음.
//   스웨덴(--source=se-riksdag)은 공포일 비우기·처음 제정일·처음 본 날(riksdagen publicerad)·개정 표시도 함께 고친다.
if (has("--backfill-effective")) {
  if (!db) {
    console.error("--backfill-effective 는 DB 설정이 있어야 합니다(--sample 과 같이 쓸 수 없음).");
    process.exit(2);
  }
  if (dryRun && has("--preview")) {
    console.error("--dry-run 과 --preview 는 같이 쓰지 않습니다(--dry-run 은 묻지 않음, --preview 는 묻고 쓰지 않음).");
    process.exit(2);
  }
  const mode = dryRun ? "dry-run" : has("--preview") ? "preview" : "write";
  const { backfillEffective, EFFECTIVE_SOURCES } = await import("./overseas-check.ts");
  const label = { "dry-run": "dry-run: 묻지 않고 대상·예상만", preview: "preview: 묻고 바뀔 값만 보여 줌, 쓰지 않음", write: "표에 씀" }[mode];
  console.log(`== 시행일 채우기 (${label}) 대상 사이트: ${EFFECTIVE_SOURCES.filter((s) => !sources.length || sources.includes(s)).join(", ")}`);
  const t0 = Date.now();
  try {
    const res = await backfillEffective({ db, mode, sources, log: (l) => console.log(l) });
    const sum = (k) => res.reduce((n, r) => n + r[k], 0);
    if (mode === "dry-run") {
      console.log(`== 합계: 대상 ${sum("target")}줄, 예상 요청 ${sum("estCalls")}번, 약 ${sum("estSeconds")}초(사이트를 차례로). 사이트에 묻지 않았고 표에 쓰지 않았습니다.`);
    } else {
      console.log(
        `== 합계: 대상 ${sum("target")}줄 → 시행일 찾음 ${sum("filled")}건(여러 개 ${sum("multi")}), 시행일 없음 ${sum("noDate")}건, 실패 ${sum("failed")}건 / 호출 ${sum("calls")}번, ${Math.round((Date.now() - t0) / 100) / 10}초`,
      );
      for (const r of res.filter((x) => x.skipped)) console.log(`  건너뜀·멈춤 [${r.source}] ${r.skipped}`);
      // 베트남 전자관보(9단계): 충돌(건너뜀)·못 찾음
      for (const r of res.filter((x) => x.conflicts?.length || x.unmatched)) console.log(`  [${r.source}] 충돌(건너뜀) ${r.conflicts?.length ?? 0}건, 목록에서 못 찾음 ${r.unmatched ?? 0}건`);
      console.log(mode === "preview" ? "preview 라 표에 쓰지 않았습니다." : "표 regulation_overseas_docs 를 고쳤습니다.");
    }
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
  const result = await runOverseasCheck({ dryRun, sample, db, items, sources, itemNos, since, loadHistory, recheckBody, log: (l) => console.log(l) });
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const outDir = path.resolve(repoRoot, "..", "regulation-output");
  await mkdir(outDir, { recursive: true });
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date())
    .replaceAll("-", "");
  // 시험 옵션(--source, --item)을 쓰면 이름에 붙여 전체 실행 파일을 덮어쓰지 않는다.
  const tag = [loadHistory && `history-${since}`, dryRun && "dryrun", sample && "sample", sources.length && `source-${sources.join("+")}`, itemNos.length && `item-${itemNos.join("+")}`]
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
        since: result.since,
        skipped: r.skippedReason || null,
        errors: r.errors,
        newDocKeys: r.newDocs?.map((d) => d.docKey) ?? null,
        history: r.history,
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
