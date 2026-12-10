/**
 * 단가 추세를 겨울철(7월~이듬해 6월) 단위로 요약하고, 그래프에 그을 월별 중앙값을 낸다.
 * 월 중앙값은 공고가 적은 달에 크게 흔들려, 공고가 MONTH_MIN_COUNT 건 이상인 달만 낸다(2026-12-10 결정).
 * DB나 외부 서비스를 부르지 않는다.
 */
import { methodGroupOf } from "./contract-method";

type SeasonPoint = { openedAt: string; tonPrice: number; contractMethod: string | null };

const SEOUL_OFFSET = 9 * 60 * 60 * 1000;

/** 이동 중앙값에 쓰는 공고 수 */
export const ROLLING_COUNT = 15;

/** 하한율로 거르는 단추 */
export const FLOOR_FILTERS = [
  { value: "all", label: "전체" },
  { value: "yes", label: "하한율 있음" },
  { value: "no", label: "하한율 없음(희망수량 등)" },
] as const;

export type FloorFilterValue = (typeof FLOOR_FILTERS)[number]["value"];

export function parseFloorFilter(value: string): (typeof FLOOR_FILTERS)[number] {
  return FLOOR_FILTERS.find((filter) => filter.value === value) ?? FLOOR_FILTERS[0];
}

export function pickByFloor<T extends { hasFloor: boolean }>(points: T[], filter: FloorFilterValue): T[] {
  return filter === "all" ? points : points.filter((point) => point.hasFloor === (filter === "yes"));
}

/** 이 시각이 든 겨울철의 시작 연도. 서울 날짜로 7월부터 새 철이다. */
export function seasonYear(iso: string | Date): number {
  const seoul = new Date(new Date(iso).getTime() + SEOUL_OFFSET);
  return seoul.getUTCMonth() >= 6 ? seoul.getUTCFullYear() : seoul.getUTCFullYear() - 1;
}

/** 2026 → '2026~27 겨울철' */
export function seasonLabel(year: number): string {
  return `${year}~${String(year + 1).slice(2)} 겨울철`;
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export type SeasonRow = { year: number; label: string; median: number; count: number; privateCount: number; openCount: number; change: number | null };

/** 철마다의 중앙값과 건수. 오래된 철부터. change 는 바로 앞 철 대비 %(앞 철이 없으면 null). */
export function seasonSummaries(points: SeasonPoint[]): SeasonRow[] {
  const bySeason = new Map<number, SeasonPoint[]>();
  for (const point of points) {
    const year = seasonYear(point.openedAt);
    bySeason.set(year, [...(bySeason.get(year) ?? []), point]);
  }
  const rows: SeasonRow[] = [];
  for (const year of [...bySeason.keys()].sort((a, b) => a - b)) {
    const list = bySeason.get(year)!;
    const value = medianOf(list.map((point) => point.tonPrice));
    const before = rows.at(-1);
    rows.push({
      year,
      label: seasonLabel(year),
      median: value,
      count: list.length,
      privateCount: list.filter((point) => methodGroupOf(point.contractMethod) === "private").length,
      openCount: list.filter((point) => methodGroupOf(point.contractMethod) === "open").length,
      change: before && before.year === year - 1 ? ((value - before.median) / before.median) * 100 : null,
    });
  }
  return rows;
}

export type SeasonToDate = { year: number; median: number; count: number; last: { median: number; count: number } | null; change: number | null };

/**
 * 이번 철의 지금까지 중앙값과, 지난 철의 같은 시점까지 중앙값.
 * 철 안에서도 초겨울과 늦겨울 단가가 달라, 지난 철 전체가 아니라 같은 날짜까지만 견준다.
 */
export function seasonToDate(points: SeasonPoint[], now: Date): SeasonToDate | null {
  const year = seasonYear(now);
  const current = points.filter((point) => seasonYear(point.openedAt) === year && new Date(point.openedAt) <= now);
  if (current.length === 0) return null;
  const yearAgo = new Date(now);
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);
  const previous = points.filter((point) => seasonYear(point.openedAt) === year - 1 && new Date(point.openedAt) <= yearAgo);
  const value = medianOf(current.map((point) => point.tonPrice));
  const last = previous.length ? { median: medianOf(previous.map((point) => point.tonPrice)), count: previous.length } : null;
  return { year, median: value, count: current.length, last, change: last ? ((value - last.median) / last.median) * 100 : null };
}

/**
 * 공고를 개찰 순서로 늘어놓고, 각 공고까지 최근 count 건의 중앙값.
 * 공고가 count 건 쌓이기 전의 자리는 내지 않는다. points 는 개찰 순서여야 한다.
 */
export function rollingMedian(points: Array<{ openedAt: string; tonPrice: number }>, count = ROLLING_COUNT): Array<{ t: number; median: number; count: number }> {
  const rows: Array<{ t: number; median: number; count: number }> = [];
  for (let index = count - 1; index < points.length; index += 1) {
    const window = points.slice(index - count + 1, index + 1).map((point) => point.tonPrice);
    rows.push({ t: new Date(points[index].openedAt).getTime(), median: medianOf(window), count });
  }
  return rows;
}

/** 월별 중앙값을 내는 데 필요한 그 달의 최소 공고 수. 이보다 적은 달은 값을 내지 않는다(그래프는 그 구간을 흐린 점선으로 건너뛴다). */
export const MONTH_MIN_COUNT = 3;

export type MonthMedian = {
  /** 그 달 가운데 시각(그래프 가로 위치) */
  t: number;
  /** 예: 26년 11월 */
  label: string;
  /** 공고가 MONTH_MIN_COUNT 건보다 적으면 null(실선을 끊고 점선으로 건너뛴다) */
  median: number | null;
  count: number;
};

/**
 * from~to 사이 달마다(서울 기준) 공고의 톤당 단가 중앙값. 빈 달도 median null 로 넣어 실선이 끊기게 한다.
 * 평균이 아니라 중앙값이라 대량 공고 하나에 덜 흔들린다.
 */
export function monthlyMedians(points: Array<{ t: number; price: number }>, from: number, to: number, minCount = MONTH_MIN_COUNT): MonthMedian[] {
  const rows: MonthMedian[] = [];
  const first = new Date(from + SEOUL_OFFSET);
  for (let year = first.getUTCFullYear(), month = first.getUTCMonth(); ; month += 1) {
    if (month > 11) {
      year += 1;
      month = 0;
    }
    const start = Date.UTC(year, month, 1) - SEOUL_OFFSET;
    if (start > to) break;
    const end = Date.UTC(year, month + 1, 1) - SEOUL_OFFSET;
    const prices = points.filter((point) => point.t >= start && point.t < end).map((point) => point.price);
    rows.push({
      t: start + (end - start) / 2,
      label: `${String(year).slice(2)}년 ${month + 1}월`,
      median: prices.length >= minCount ? medianOf(prices) : null,
      count: prices.length,
    });
  }
  return rows;
}
