// 조회 실패 연속 횟수 세기. 새 표 없이 실행 기록(collection_runs)만 거꾸로 센다. 화면 팝업(page.tsx)과 알림 메일(run-check.ts)이 같이 쓴다.
//
// - 실패 열쇠 = 출처 + 품목 열쇠(세관장확인·HS 점검은 HS 10자리, A·B·C는 CAS, 법령은 법령 이름). 품목을 못 읽으면 출처만.
//   해외 규제(regulation-overseas-<사이트>)는 사이트 하나가 출처이고 품목 열쇠는 없다.
//   실행 기록의 오류 줄 앞부분만 읽는다(run-check.ts recordRuns: "HS10: 오류", "A CAS: 오류", 법령 "이름: 오류"). 오류 원문은 밖으로 내보내지 않는다.
// - 하루(서울 날짜)에 같은 실행 기록 출처가 여러 번 돌았으면 그날 마지막 기록만 본다.
// - 가장 최근 날부터 거꾸로, 그 열쇠가 실패한 날이 이어지는 만큼 센다. 그 출처가 성공한 날(또는 다른 열쇠만 실패한 날)을 만나면 멈춘다.
//   그 출처가 돌지 않은 날은 건너뛴다(셈에 넣지도, 끊지도 않는다).
// - FAILURE_STREAK_ALERT(3)번 이상 이어진 것만 화면 팝업과 메일에 넣는다. 하루 이틀 실패는 보이지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { SITES, SITE_BY_SOURCE, type OverseasSource } from "../_adapters/overseas/common";
import { CHEM_SOURCES_SHORT, SOURCE_INFO } from "./change-words";
import { BACKUP_SOURCES, causeOf, type FailureCause } from "./failure-cause";

const SEOUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const seoulDate = (d: Date) => SEOUL_DAY.format(d);

/** 이만큼 연속으로 실패하면 화면 팝업·메일에 넣는다. */
export const FAILURE_STREAK_ALERT = 3;

/** 실행 기록 출처(collection_runs.source) 중 규제 매일 확인이 남기는 것 */
// regulation-hs(매일 HS 점검 UNI-PASS)는 2026-12-05(40단계)부터 남기지 않아 뺀다(지난 실패 기록으로 알림이 남지 않게).
export const REGULATION_RUN_SOURCES = ["regulation-customs", "regulation-chem", "regulation-law", "regulation-assembly", "regulation-lawmaking", "regulation-agency-notices", "regulation-gazette", "regulation-designation", "regulation-food-additive", "regulation-mfds", "regulation-impfood", "regulation-supply"] as const;

/** 해외 규제 실행(run-overseas-check.mjs)이 사이트마다 남기는 실행 기록 출처: regulation-overseas-<사이트> */
export const OVERSEAS_RUN_PREFIX = "regulation-overseas-";
/** 06:30 해외 확인 안에서 돌지만 SITES 밖인 출처(12단계 베트남 국가 법률 DB 보조 확인, vn-vbpl.ts VBPL_RUN_SOURCE)와 화면 이름 */
const OVERSEAS_EXTRA_RUNS: Readonly<Record<string, string>> = { "vn-vbpl": "베트남 국가 법률 DB(vbpl.vn)", "jp-customs": "일본 세관(customs.go.jp)", "jp-maff": "일본 농림수산성 비료 고시(maff.go.jp)", "jp-mhlw": "일본 후생노동성 직장 화학물질 대책(mhlw.go.jp)", "jp-nite": "일본 NITE-CHRIP 업데이트 이력", "tw-trade": "대만 국제무역서 공고", "tw-customs": "대만 關務署(세관)", "tw-cha": "대만 화학물질관리서", "jp-caa": "일본 소비자청 식품첨가물", "eu-food-additives": "EU 식품첨가물 DB", "uk-hse": "영국 HSE 화학물질 목록(hse.gov.uk)", "au-fsanz": "호주·뉴질랜드 식품기준청(FSANZ)", "vn-chinhphu-draft": "베트남 정부 포털 법령 초안" };
export const OVERSEAS_RUN_SOURCES: readonly string[] = [...SITES.map((s) => s.source), ...Object.keys(OVERSEAS_EXTRA_RUNS)].map((s) => OVERSEAS_RUN_PREFIX + s);

export type RunRecord = { source: string; startedAt: string; success: boolean; error: string | null };

/** 실패 하나: 출처 이름(화면·메일에 보이는 이름) + 품목 열쇠(없으면 "") */
export type FailureKey = { label: string; key: string };

export type FailureStreak = FailureKey & {
  source: string; // 실행 기록 출처(collection_runs.source)
  cause: FailureCause; // 가장 최근 실패의 원인(failure-cause.ts). 날 수를 세는 데는 쓰지 않는다
  backupOk: boolean; // 같은 나라의 새 법령을 받는 다른 공식 출처가 그날 이후 모두 성공(BACKUP_SOURCES 에 있는 출처만)
  days: number; // 연속 실패 날 수
  firstDay: string; // 이어진 실패의 처음 날(서울 YYYY-MM-DD)
  lastDay: string; // 가장 최근 실패 날
};

/** 화학물질 출처 이름(실행 기록에는 코드 안 이름 A/B/C 한 글자로 남는다. 화면·메일 이름은 change-words.ts) */
const CHEM_LABEL: Record<string, string> = {
  A: SOURCE_INFO.A.label,
  B: SOURCE_INFO.B.label,
  C: SOURCE_INFO.C.label,
  D: SOURCE_INFO.D.label, // 유독물 GHS(42단계)
  E: SOURCE_INFO.E.label, // 해상 위험물(42단계). 소방청 조회가 실패한 날은 이것도 실패로 남는다
};

/** 실패한 실행 기록 한 줄에서 실패 열쇠들을 읽는다. 성공이면 빈 목록. */
export function failureKeys(r: RunRecord): FailureKey[] {
  if (r.success) return [];
  const lines = String(r.error ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const out = new Map<string, FailureKey>();
  const add = (label: string, key = "") => out.set(`${label}\u0000${key}`, { label, key });
  if (r.source === "regulation-customs" || r.source === "regulation-hs") {
    // regulation-hs 는 2026-12-05(40단계)부터 남기지 않는다(읽기 목록에서도 뺐다). 지난 기록을 읽게 되더라도 이름은 이렇게
    const label = r.source === "regulation-customs" ? SOURCE_INFO.customs.label : "HS 점검(지난 기록)";
    const codes = lines.map((l) => l.match(/^(\d{10}):/)?.[1]).filter((c): c is string => Boolean(c));
    if (codes.length === 0) add(label);
    for (const c of codes) add(label, c);
  } else if (r.source.startsWith(OVERSEAS_RUN_PREFIX)) {
    // 해외 규제: 사이트 하나가 출처다(품목 열쇠 없음). 화면·메일 이름 "해외 규제 · <사이트 이름>".
    const src = r.source.slice(OVERSEAS_RUN_PREFIX.length);
    const site = SITE_BY_SOURCE[src as OverseasSource];
    add(`해외 규제 · ${site?.siteKo ?? OVERSEAS_EXTRA_RUNS[src] ?? src}`);
  } else if (r.source === "regulation-agency-notices") {
    // 기관 누리집 행정예고(2026-12-04, 31단계): 오류 줄 앞의 기관 이름(식약처·농진청·관세청)이 열쇠
    const ags = lines.map((l) => l.match(/^(식약처|농진청|관세청)/)?.[1]).filter((a): a is string => Boolean(a));
    if (ags.length === 0) add("기관 행정예고");
    for (const a of ags) add("기관 행정예고", a);
  } else if (r.source === "regulation-designation") {
    // 유해화학물질 지정 고시(2026-12-07, 50단계 3): 오류 줄 "인체등유해성물질: …" 처럼 고시 짧은 이름이 앞에
    const ns = lines.map((l) => l.match(/^(인체등유해성물질|제한물질·금지물질|사고대비물질):/)?.[1]).filter((n): n is string => Boolean(n));
    if (ns.length === 0) add("유해화학물질 지정 고시(국가법령정보)");
    for (const n of ns) add("유해화학물질 지정 고시(국가법령정보)", n);
  } else if (r.source === "regulation-food-additive") {
    // 식품첨가물공전(2026-12-08, 60단계): 출처 하나(품목 열쇠 없음). 일주일에 한 번 받는 날만 기록된다
    add("식품첨가물공전(식품안전나라)");
  } else if (r.source === "regulation-mfds") {
    // 식약처 공지·공고·국외법령(2026-12-09, 77단계): 오류 줄 앞의 게시판 이름이 열쇠
    const bs = lines.map((l) => l.match(/^(공지|공고|국외법령):/)?.[1]).filter((b): b is string => Boolean(b));
    if (bs.length === 0) add("식약처 공지·공고(식품의약품안전처)");
    for (const b of bs) add("식약처 공지·공고(식품의약품안전처)", b);
  } else if (r.source === "regulation-supply") {
    // 매점매석·긴급수급조정 고시 감시(2026-12-09, 84단계): 출처 하나
    add("매점매석·긴급수급조정 고시(국가법령정보)");
  } else if (r.source === "regulation-impfood") {
    // 수입식품정보마루(2026-12-09, 78단계): 오류 줄 앞의 목록 이름이 열쇠
    const bs = lines.map((l) => l.match(/^(통관단계 검사지시|수입금지제품|수입식품 부적합)/)?.[1]).filter((b): b is string => Boolean(b));
    if (bs.length === 0) add("수입식품정보마루(식품의약품안전처)");
    for (const b of bs) add("수입식품정보마루(식품의약품안전처)", b);
  } else if (r.source === "regulation-gazette") {
    // 전자관보(2026-12-05, 37단계): 출처 하나(품목 열쇠 없음). 키가 없어 샘플로 돈 날은 기록하지 않는다(run-check.ts)
    add("관보(행정안전부 전자관보)");
  } else if (r.source === "regulation-lawmaking") {
    add("입법·행정예고(국민참여입법센터)");
  } else if (r.source === "regulation-assembly") {
    // 국회 법률안은 품목 구분 없이 출처별로 집계한다.
    add("국회 법률안(열린국회정보)");
  } else if (r.source === "regulation-law") {
    // 법령 기록의 오류는 "법령 이름: 오류" 줄들, 통째로 실패하면 그 밖의 글. 이름을 못 읽으면 출처만.
    const names = lines.map((l) => l.match(/^([^:]{2,80}?):\s/)?.[1]).filter((n): n is string => Boolean(n));
    if (names.length === 0) add("법령(국가법령정보)");
    for (const n of names) add("법령(국가법령정보)", n);
  } else {
    // A~E: "A 7722-64-7: ..." 처럼 출처로 시작한다. 없으면(DB 오류 등) 화학물질 출처 전체로 본다.
    const hits = lines.map((l) => l.match(/^([A-E]) (\d{2,7}-\d{2}-\d)?/)).filter((m): m is RegExpMatchArray => m != null);
    if (hits.length === 0) add(`화학물질 출처(${CHEM_SOURCES_SHORT})`);
    for (const m of hits) add(CHEM_LABEL[m[1]], m[2] ?? "");
  }
  return [...out.values()];
}

/** 실행 기록들로 지금 이어지고 있는 실패의 연속 날 수를 센다. 연속 1일 이상인 것만, 긴 순. */
export function failureStreaks(records: RunRecord[]): FailureStreak[] {
  // 실행 기록 출처별 → 날짜별 마지막 기록
  const bySource = new Map<string, Map<string, RunRecord>>();
  for (const r of records) {
    const day = seoulDate(new Date(r.startedAt));
    const days = bySource.get(r.source) ?? new Map<string, RunRecord>();
    const prev = days.get(day);
    if (!prev || prev.startedAt < r.startedAt) days.set(day, r);
    bySource.set(r.source, days);
  }
  /** 다른 공식 출처들의 마지막 기록이 모두 성공이고, 이 실패 날보다 오래되지 않았을 때만 참 */
  const backupOk = (source: string, day: string): boolean => {
    const others = BACKUP_SOURCES[source] ?? [];
    return (
      others.length > 0 &&
      others.every((o) => {
        const last = [...(bySource.get(o)?.entries() ?? [])].sort((a, b) => (a[0] < b[0] ? 1 : -1))[0];
        return last != null && last[0] >= day && last[1].success;
      })
    );
  };
  const out: FailureStreak[] = [];
  for (const [source, days] of bySource) {
    const ordered = [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)); // 최근 날 먼저
    if (ordered.length === 0) continue;
    const [latestDay, latest] = ordered[0];
    for (const k of failureKeys(latest)) {
      let count = 0;
      let first = latestDay;
      for (const [day, rec] of ordered) {
        const hit = failureKeys(rec).some((x) => x.label === k.label && x.key === k.key);
        if (!hit) break;
        count += 1;
        first = day;
      }
      out.push({ ...k, source, cause: causeOf(latest.error, k.key), backupOk: backupOk(source, latestDay), days: count, firstDay: first, lastDay: latestDay });
    }
  }
  return out.sort((a, b) => b.days - a.days || a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
}

/** 팝업·메일에 넣을 것: FAILURE_STREAK_ALERT번 이상 이어진 실패 */
export function alertingStreaks(records: RunRecord[]): FailureStreak[] {
  return failureStreaks(records).filter((s) => s.days >= FAILURE_STREAK_ALERT);
}

/** 연속 실패를 세려고 읽는 실행 기록 수(한국 출처 4개 + 해외 9곳 × 하루 여러 번 실행을 넉넉히) */
const STREAK_RUN_LIMIT = 600;

/** 실행 기록(collection_runs)을 최근 것부터 읽는다. 읽기만 한다. 화면(page.tsx)과 매일 실행(run-check.ts)이 같이 쓴다. */
export async function loadRecentRuns(db: SupabaseClient): Promise<RunRecord[]> {
  const { data, error } = await db
    .from("collection_runs")
    .select("source, started_at, success, error")
    .in("source", [...REGULATION_RUN_SOURCES, ...OVERSEAS_RUN_SOURCES])
    .order("started_at", { ascending: false })
    .limit(STREAK_RUN_LIMIT);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  return (data ?? []).map((r) => ({
    source: String(r.source),
    startedAt: String(r.started_at),
    success: Boolean(r.success),
    error: r.error == null ? null : String(r.error),
  }));
}
