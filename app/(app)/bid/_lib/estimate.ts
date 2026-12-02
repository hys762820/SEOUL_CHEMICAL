/**
 * 예상 낙찰 단가와 예상 이익 계산. 화면과 떨어져 있어 DB나 외부 서비스를 부르지 않는다.
 * - 예상 낙찰 단가: 같은 품목의 최근 기준 단가를 통계로 요약한 톤당 참고값(부가세 제외).
 *   이 공고에 얼마를 써야 낙찰되는지를 추천하는 값이 아니다.
 * - 예상 이익: 단가에서 원가를 뺀 값. 투찰을 권하거나 말리는 판정이 아니다.
 * 공고 상세와 단가 추세 화면이 같은 함수를 써서, 품목과 기간이 같으면 같은 값이 나온다.
 */

export const PERIODS = [
  { value: "1", label: "1개월", months: 1 },
  { value: "3", label: "3개월", months: 3 },
  { value: "6", label: "6개월", months: 6 },
  { value: "12", label: "1년", months: 12 },
  { value: "all", label: "전체", months: null },
] as const;

export type Period = (typeof PERIODS)[number];

/** 근거 공고가 이보다 적으면 '자료 부족'으로 알린다. */
export const MIN_ESTIMATE_COUNT = 5;

/** 기간의 시작 시각(ISO). 전체이면 빈 문자열이라 모든 시각보다 앞선다. */
export function periodSince(period: Period, now: Date): string {
  return period.months ? new Date(now.getTime() - period.months * 30.4375 * 24 * 60 * 60 * 1000).toISOString() : "";
}

type PricePoint = { tonPrice: number; basis: "contract" | "award"; itemId: number | null; openedAt: string; noticeNo: string };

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

export type PriceStats = {
  count: number;
  /** 한가운데 값 */
  median: number;
  /** 가운데 절반의 아래 끝(낮은 쪽 25%를 뺀 값)과 위 끝(높은 쪽 25%를 뺀 값) */
  low: number;
  high: number;
  min: number;
  max: number;
  /** 실제 공급 업체(계약) 기준 건수와 계약 전(최종 낙찰자) 기준 건수 */
  contractCount: number;
  awardCount: number;
  /** 근거가 MIN_ESTIMATE_COUNT 건 이상인지 */
  enough: boolean;
};

/** 기준 단가 여러 건을 요약한다. 한 건도 없으면 null. */
export function priceStats(points: Array<{ tonPrice: number; basis: "contract" | "award" }>): PriceStats | null {
  if (points.length === 0) return null;
  const sorted = points.map((point) => point.tonPrice).sort((a, b) => a - b);
  const contractCount = points.filter((point) => point.basis === "contract").length;
  return {
    count: sorted.length,
    median: Math.round(quantile(sorted, 0.5)),
    low: Math.round(quantile(sorted, 0.25)),
    high: Math.round(quantile(sorted, 0.75)),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    contractCount,
    awardCount: sorted.length - contractCount,
    enough: sorted.length >= MIN_ESTIMATE_COUNT,
  };
}

export type Profit = {
  /** 톤당 이익(원). 음수면 손해 */
  perTon: number;
  /** 이익률(%) = 이익 ÷ 단가 */
  rate: number;
  /** 총 이익 = 톤당 이익 × 톤수. 톤수를 모르면 null */
  total: number | null;
  /** 원가가 단가 이상인지 */
  loss: boolean;
};

/** 단가(톤당, 부가세 제외)에서 원가(톤당, 부가세 제외)를 뺀다. */
export function profit(price: number, cost: number, tons: number | null): Profit {
  const perTon = price - cost;
  return {
    perTon,
    rate: (perTon / price) * 100,
    total: tons && tons > 0 ? perTon * tons : null,
    loss: perTon <= 0,
  };
}

/** a 가 b 보다 몇 % 높은지(음수면 낮음) */
export function percentAbove(a: number, b: number): number {
  return ((a - b) / b) * 100;
}
