/**
 * 예상 낙찰 단가와 예상 이익 계산. 화면과 떨어져 있어 DB나 외부 서비스를 부르지 않는다.
 * - 예상 낙찰 단가: 하한율이 있는 공고에서 그 공고의 추정 톤당 단가 × 낙찰하한율(부가세 제외).
 *   하한율이 없는 공고는 같은 품목·같은 낙찰방법의 참고 범위를 낸다.
 *   이 공고에 얼마를 써야 낙찰되는지를 추천하는 값이 아니다.
 * - 예상 이익: 단가에서 원가를 뺀 값. 투찰을 권하거나 말리는 판정이 아니다.
 * 기간 요약(priceStats, pickPoints)은 단가 추세 화면과 업체 상세가 같이 쓴다.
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
  { value: "all", label: "전체", months: null },
] as const;
export const COMPANY_DEFAULT_PERIOD = COMPANY_PERIODS[1];

/** 근거 공고가 이보다 적으면 '자료 부족'으로 알린다. */
export const MIN_ESTIMATE_COUNT = 5;

/** 기간의 시작 시각(ISO). 전체이면 빈 문자열이라 모든 시각보다 앞선다. */
export function periodSince(period: { months: number | null }, now: Date): string {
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

/** 예상 낙찰 단가 범위에 쓰는 '낙찰 ÷ 추정' 비율의 아래·위 끝(가운데 80%) */
const FLOOR_RANGE_LOW = 0.1;
const FLOOR_RANGE_HIGH = 0.9;

type FloorPoint = { tonPrice: number; noticeTonPrice: number | null; floorRate: number | null; hasFloor: boolean; itemId: number | null; noticeNo: string };

const sameRate = (a: number | null, b: number) => a !== null && Math.abs(a - b) < 0.0005;

export type FloorEstimate<T> = {
  /** 예상 낙찰 단가 = 추정 톤당 단가 × 낙찰하한율 */
  center: number;
  /** 지난 낙찰의 '낙찰 ÷ 추정' 비율로 본 범위. 근거가 모자라면 null */
  low: number | null;
  high: number | null;
  /** item: 같은 품목·같은 하한율, all: 품목과 상관없이 같은 하한율, none: 근거 부족 */
  scope: "item" | "all" | "none";
  /** 범위의 근거가 된 지난 낙찰 */
  basis: T[];
};

/**
 * 하한율이 있는 공고의 예상 낙찰 단가.
 * 하한율이 있는 공고는 낙찰이 거의 '예정가격 × 하한율'에서 정해지고, 예정가격은 기초금액 근처에서 추첨된다.
 * 그래서 품목의 다른 공고 값이 아니라 이 공고의 추정 톤당 단가에 하한율을 곱한다.
 * 범위는 같은 하한율의 지난 낙찰에서 '기준 단가 ÷ 추정 톤당 단가'가 어디쯤이었는지로 낸다.
 */
export function estimateByFloor<T extends FloorPoint>(noticeTonPrice: number, floorRate: number, points: T[], filter: { itemId: number | null; excludeNoticeNo?: string }): FloorEstimate<T> {
  const same = points.filter((point) => point.hasFloor && point.noticeTonPrice && sameRate(point.floorRate, floorRate) && point.noticeNo !== filter.excludeNoticeNo);
  const ofItem = same.filter((point) => point.itemId === filter.itemId);
  const [scope, basis] = ofItem.length >= MIN_ESTIMATE_COUNT ? (["item", ofItem] as const) : same.length >= MIN_ESTIMATE_COUNT ? (["all", same] as const) : (["none", ofItem] as const);
  const center = Math.round((noticeTonPrice * floorRate) / 100);
  if (scope === "none") return { center, low: null, high: null, scope, basis };
  const ratios = basis.map((point) => point.tonPrice / (point.noticeTonPrice as number)).sort((a, b) => a - b);
  return { center, low: Math.round(noticeTonPrice * quantile(ratios, FLOOR_RANGE_LOW)), high: Math.round(noticeTonPrice * quantile(ratios, FLOOR_RANGE_HIGH)), scope, basis };
}

/** 하한율 없는 공고를 낙찰방법끼리 묶는 이름. 희망수량경쟁끼리, 수의시담끼리 견준다. */
/** 낙찰방법을 알 수 없는 무리. 하한율이 있는지 몰라 참고 범위를 내지 않는다. */
export const UNKNOWN_METHOD_GROUPS = ["공고서참조", "낙찰방법 모름"];

export function noFloorGroup(awardMethod: string | null): string {
  if ((awardMethod ?? "").includes("희망수량")) return "희망수량경쟁";
  return awardMethod?.split("-")[0].trim() || "낙찰방법 모름";
}

type RangePoint = { tonPrice: number; basis: "contract" | "award"; itemId: number | null; openedAt: string; noticeNo: string; hasFloor: boolean; awardMethod: string | null };

/** 참고 범위를 찾아보는 기간(개월). 앞 기간에 근거가 모자라면 다음 기간으로 넓힌다. */
export const REFERENCE_MONTHS = [3, 6] as const;

/**
 * 하한율 없는 공고의 참고 범위. 같은 품목·같은 낙찰방법의 최근 기준 단가를 요약한다.
 * 최근 3개월에 근거가 모자라면 6개월로 넓히고, 그래도 모자라면 stats.enough 가 false 다.
 */
export function referenceRange<T extends RangePoint>(points: T[], filter: { itemId: number | null; awardMethod: string | null; now: Date; excludeNoticeNo?: string }): { months: number; group: string; stats: PriceStats | null; basis: T[] } {
  const group = noFloorGroup(filter.awardMethod);
  const same = points.filter((point) => point.itemId === filter.itemId && !point.hasFloor && noFloorGroup(point.awardMethod) === group && point.noticeNo !== filter.excludeNoticeNo);
  let result = { months: REFERENCE_MONTHS[0] as number, group, stats: null as PriceStats | null, basis: [] as T[] };
  for (const months of REFERENCE_MONTHS) {
    const since = new Date(filter.now.getTime() - months * 30.4375 * 24 * 60 * 60 * 1000).toISOString();
    const basis = same.filter((point) => point.openedAt >= since);
    result = { months, group, stats: priceStats(basis), basis };
    if (basis.length >= MIN_ESTIMATE_COUNT) break;
  }
  return result;
}
