/** 한 번에 고를 수 있는 품목 수 */
export const MAX_PICKED_ITEMS = 20;

/**
 * 주소의 ?item=1,3 을 품목 번호 목록으로 바꾼다.
 * 없는 품목과 중복은 버리고 번호순으로 준다. 비어 있으면 '전체 품목'이다.
 */
export function parseItemIds(raw: string, validIds: number[]): number[] {
  const valid = new Set(validIds);
  return [...new Set(raw.split(",").map(Number))]
    .filter((id) => valid.has(id))
    .sort((a, b) => a - b)
    .slice(0, MAX_PICKED_ITEMS);
}
