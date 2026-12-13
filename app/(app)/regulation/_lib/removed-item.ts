// 뺀 추가 품목의 이름 표시(2026-12-13): 지난 기록·목록에 번호만 보이지 않게 "이름 (뺀 품목)". 화면은 뒤의 말을 작은 회색으로 나눠 그린다.

const SUFFIX = " (뺀 품목)";
export const REMOVED_LABEL = SUFFIX.trim();

export const removedName = (name: string) => name + SUFFIX;

/** "이름 (뺀 품목)" → { name, removed } */
export function splitRemoved(text: string): { name: string; removed: boolean } {
  return text.endsWith(SUFFIX) ? { name: text.slice(0, -SUFFIX.length), removed: true } : { name: text, removed: false };
}
