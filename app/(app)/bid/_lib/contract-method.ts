/**
 * 계약방법 구분. 낙찰 단가 화면에서 수의계약과 경쟁입찰을 갈라 볼 때 쓴다.
 * 공고의 계약방법(수의계약, 제한경쟁, 일반경쟁, 지명경쟁)을 둘로 묶는다.
 * 계약방법이 비어 있는 공고는 어느 쪽에도 넣지 않고 '전체'에서만 보인다.
 * DB나 외부 서비스를 부르지 않는다.
 */

export const METHOD_GROUPS = [
  { value: "all", label: "전체" },
  { value: "private", label: "수의계약" },
  { value: "open", label: "경쟁입찰" },
] as const;

export type MethodGroup = (typeof METHOD_GROUPS)[number];
export type MethodGroupValue = MethodGroup["value"];

/** 공고의 계약방법이 어느 구분인지. 비어 있으면 null. */
export function methodGroupOf(contractMethod: string | null | undefined): "private" | "open" | null {
  const method = contractMethod?.trim();
  if (!method) return null;
  return method.includes("수의") ? "private" : "open";
}

/** 주소의 값에서 구분을 찾는다. 모르는 값이면 전체. */
export function parseMethodGroup(value: string): MethodGroup {
  return METHOD_GROUPS.find((group) => group.value === value) ?? METHOD_GROUPS[0];
}

/** 구분에 맞는 점만 고른다. 전체이면 그대로 돌려준다. */
export function pickByMethod<T extends { contractMethod: string | null }>(points: T[], group: MethodGroupValue): T[] {
  return group === "all" ? points : points.filter((point) => methodGroupOf(point.contractMethod) === group);
}
