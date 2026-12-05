// 덤핑방지관세(반덤핑) 화면·메일이 같이 쓰는 이름과 계산(2026-12-04, 28단계). 서버·브라우저 어디서나 쓸 수 있다(DB 없음).
// 우리가 요약하지 않는다: 물품·공급국·관세율·기간은 원문 값. 관세율은 원문 별표의 값들(공급자별)을 가장 낮은 값~가장 높은 값으로 함께 보여 준다.

export const AD_TABLE = "regulation_antidumping_rules";
/** 관련 법령 탭 묶음 이름이자, 걸린 입법·행정예고의 law_name */
export const AD_GROUP_NAME = "덤핑방지관세 부과 규칙";

/**
 * 무역위원회 무역구제조사 진행 목록(바깥 링크만, 2026-12-04 35단계). 조사 화면에 공공누리 표시가 없어
 * (저작권정책: 표시 붙은 자료만 자유 이용) 자동 수집·저장하지 않고 새 창 링크만 둔다. 조사 내용·날짜는 적지 않는다.
 */
export const KTC_INVEST_URL = "https://www.ktc.go.kr/proInvestList.do?menuId=11";
export const KTC_INVEST_LABEL = "무역위원회 조사 진행 현황";
/** 매일 확인 실행 기록 출처(collection_runs) */
export const AD_RUN_SOURCE = "regulation-antidumping";

export type AdMatch = { no: number; level: "걸림" | "확인 필요"; hs: string[]; names: string[] };

export type AdRuleView = {
  id: number;
  kind: "부령" | "고시";
  name: string;
  lawType: string;
  promulgatedOn: string | null;
  effectiveOn: string | null;
  goods: string;
  hsCodes: string[];
  countries: string;
  rateValues: number[];
  /** 공급국·공급자·관세율 줄(고시 첨부 HWPX, 원문 그대로, 2026-12-04 31단계). 비면 별표 값(rateValues)만 또는 "원문 확인" */
  rateRows: { country: string; supplier: string; rate: string }[];
  periodStart: string | null;
  periodEnd: string | null;
  periodText: string | null;
  matched: AdMatch[];
  url: string;
};

/** 부과 기간 보기: 원문 끝 날짜 / "…부터 N년간"이면 그 문장이 든 부칙 날짜(없으면 시행일) + N년(계산) / 없으면 원문 확인 */
export type AdPeriod =
  | { kind: "dated"; start: string | null; end: string }
  | { kind: "years"; start: string; end: string; years: number; sentence: string }
  | { kind: "unknown" };

function addYears(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return d.toISOString().slice(0, 10);
}

export function adPeriod(r: Pick<AdRuleView, "periodStart" | "periodEnd" | "periodText" | "effectiveOn">): AdPeriod {
  if (r.periodEnd) return { kind: "dated", start: r.periodStart, end: r.periodEnd };
  const years = Number(r.periodText?.match(/(\d+)\s*년간/)?.[1]);
  // 시작일: 그 문장이 든 부칙의 날짜(antidumping.ts parseAdBody). 없으면 시행일
  const start = r.periodStart ?? r.effectiveOn;
  if (years > 0 && start && r.periodText) return { kind: "years", start, end: addYears(start, years), years, sentence: r.periodText };
  return { kind: "unknown" };
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** 끝나는 날까지 남은 날(오늘이 끝나는 날이면 0). 끝났으면 음수. 기간을 모르면 null */
export function adDaysLeft(p: AdPeriod, today: string): number | null {
  return p.kind === "unknown" ? null : daysBetween(today, p.end);
}

/** 고시(잠정)는 원문 끝 날짜가 지났으면 끝남. "현행"으로 남아 있어도 걸림 목록에 넣지 않는다. 부령은 목록에서 빠질 때 끝난다. */
export function adEnded(r: Pick<AdRuleView, "kind" | "periodEnd">, today: string): boolean {
  return r.kind === "고시" && r.periodEnd != null && r.periodEnd < today;
}

/** 관세율 글자: "12.87%" / "공급자별 12.87~33.97%" / "원문 확인" */
export function adRateText(values: number[]): string {
  const v = [...new Set(values)].sort((a, b) => a - b);
  if (v.length === 0) return "원문 확인";
  if (v.length === 1) return `${v[0]}%`;
  return `공급자별 ${v[0]}~${v.at(-1)}%`;
}

/** 공급국 짧게: "중국(공급국), 대만(관세영역)" → "중국·대만", "중국 및 호주" → "중국·호주" */
export function adCountriesShort(countries: string): string {
  return countries
    .replace(/\([^)]*\)/g, "")
    .split(/\s*(?:,|ㆍ|·|및)\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .join("·");
}

/** 변경 내역·메일의 원문 링크 종류: 잠정덤핑방지관세 고시는 행정규칙, 그 밖은 법령(감시 목록에 없는 이름이라 law-watch.ts 로 알 수 없음) */
export function adLawKind(name: string): "law" | "admrul" {
  return /잠정덤핑방지관세/.test(name) ? "admrul" : "law";
}
