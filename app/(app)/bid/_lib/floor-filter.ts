/**
 * 낙찰 단가 화면에서 하한율(낙찰하한율) 있는 공고와 없는 공고(희망수량경쟁 등)를 나눠 보는 거르기.
 * 예전에는 겨울철(7월~이듬해 6월)별 공고 수도 여기서 셌지만, 화면에서 그 표를 빼며 지웠다(2026-12-11 결정).
 * DB나 외부 서비스를 부르지 않는다.
 */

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
