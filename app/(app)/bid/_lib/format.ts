/** 화면에 쓰는 표시 형식. 시각은 항상 서울 시각으로 보여 준다. */

const SEOUL = "Asia/Seoul";

export function formatWon(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  return `${Math.round(value).toLocaleString("ko-KR")}원`;
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return "-";
  return value.toLocaleString("ko-KR", { maximumFractionDigits: digits });
}

export function formatRate(value: number | null | undefined): string {
  if (value === null || value === undefined) return "-";
  return `${value.toFixed(3)}%`;
}

/**
 * 서울 날짜 값 2026-11-24. 계산(오늘·어제, 남은 날, 연도)에 쓰는 값이다.
 * 화면에 날짜를 보일 때는 공용 표시 함수 `@/lib/shared/date-format`을 쓴다(UI 통일 3단계).
 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("sv-SE", { timeZone: SEOUL, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** 서울 날짜 기준으로 마감까지 남은 날 수. 오늘 마감이면 0, 지났으면 음수. */
export function daysUntil(iso: string | null | undefined, now: Date): number | null {
  if (!iso) return null;
  const day = (d: Date) => Date.parse(`${formatDate(d.toISOString())}T00:00:00Z`);
  return Math.round((day(new Date(iso)) - day(now)) / (24 * 60 * 60 * 1000));
}

export function formatDday(days: number | null): string {
  if (days === null) return "-";
  if (days < 0) return "마감";
  if (days === 0) return "오늘 마감";
  return `D-${days}`;
}

export const REVIEW_STATUSES = [
  { value: "unreviewed", label: "미검토" },
  { value: "waiting", label: "투찰대기" },
  { value: "done", label: "투찰완료" },
  { value: "impossible", label: "투찰 불가" },
] as const;

export type ReviewStatus = (typeof REVIEW_STATUSES)[number]["value"];

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return REVIEW_STATUSES.some((s) => s.value === value);
}

export function reviewLabel(value: string): string {
  return REVIEW_STATUSES.find((s) => s.value === value)?.label ?? value;
}
