/**
 * 낙찰 단가 화면와 업체 상세가 같이 쓰는 기간 단추와 점 고르기. DB나 외부 서비스를 부르지 않는다.
 * 예상 낙찰 단가와 참고 범위(여러 공고 단가의 중앙값)는 화면에서 빠져 지웠다(2026-12-11 결정).
 */

export const PERIODS = [
  { value: "1", label: "1개월", months: 1 },
  { value: "3", label: "3개월", months: 3 },
  { value: "6", label: "6개월", months: 6 },
  { value: "12", label: "1년", months: 12 },
  { value: "all", label: "전체", months: null },
] as const;

export type Period = (typeof PERIODS)[number];

/**
 * 업체 상세의 기간. 한 업체가 한 품목에 쓰는 투찰은 1년에 몇 건뿐이라 3년을 두고 기본으로 쓴다.
 * 짧은 기간(1·3·6개월)은 점이 너무 적어 뺐다.
 */
export const COMPANY_PERIODS = [
  { value: "12", label: "1년", months: 12 },
  { value: "36", label: "3년", months: 36 },
  // 과거 자료 받기가 5년(260주)을 거슬러 올라가므로 가장 긴 기간은 5년이다. 예전 주소의 period=all 은 화면에서 5년으로 읽는다.
  { value: "60", label: "5년", months: 60 },
] as const;
export const COMPANY_DEFAULT_PERIOD = COMPANY_PERIODS[1];

/** 기간의 시작 시각(ISO). 전체이면 빈 문자열이라 모든 시각보다 앞선다. */
export function periodSince(period: { months: number | null }, now: Date): string {
  return period.months ? new Date(now.getTime() - period.months * 30.4375 * 24 * 60 * 60 * 1000).toISOString() : "";
}

type PricePoint = { tonPrice: number; itemId: number | null; openedAt: string; noticeNo: string };

/** 품목과 기간에 맞는 점만 고른다. excludeNoticeNo 는 지금 보고 있는 공고 자신을 근거에서 뺄 때 쓴다. */
export function pickPoints<T extends PricePoint>(points: T[], filter: { itemId: number | null | undefined; since: string; excludeNoticeNo?: string }): T[] {
  if (!filter.itemId) return [];
  return points.filter((point) => point.itemId === filter.itemId && point.openedAt >= filter.since && point.noticeNo !== filter.excludeNoticeNo);
}

/** 정렬된 값에서 q(0~1) 위치의 값. 두 값 사이면 비례해서 잡는다. */
export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}
