/**
 * 단가 추세를 겨울철(7월~이듬해 6월) 단위로 나누고 철마다 공고 수를 센다.
 * 여러 공고의 단가를 묶은 중앙값·평균은 내지 않는다. 공고마다 물량·지역·조건이 달라 한 숫자로 묶으면 부정확하다(2026-12-11 결정).
 * DB나 외부 서비스를 부르지 않는다.
 */
import { methodGroupOf } from "./contract-method";

type SeasonPoint = { openedAt: string; contractMethod: string | null };

const SEOUL_OFFSET = 9 * 60 * 60 * 1000;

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

export type SeasonRow = { year: number; label: string; count: number; privateCount: number; openCount: number };

/** 철마다의 공고 수(전체, 수의계약, 경쟁입찰). 오래된 철부터. */
export function seasonCounts(points: SeasonPoint[]): SeasonRow[] {
  const bySeason = new Map<number, SeasonPoint[]>();
  for (const point of points) {
    const year = seasonYear(point.openedAt);
    bySeason.set(year, [...(bySeason.get(year) ?? []), point]);
  }
  return [...bySeason.keys()]
    .sort((a, b) => a - b)
    .map((year) => {
      const list = bySeason.get(year)!;
      return {
        year,
        label: seasonLabel(year),
        count: list.length,
        privateCount: list.filter((point) => methodGroupOf(point.contractMethod) === "private").length,
        openCount: list.filter((point) => methodGroupOf(point.contractMethod) === "open").length,
      };
    });
}
