// 111단계(2026-12-11): 변경 내역 한 줄에 걸린 품목 전체(메일 알림 거르기용). 서버에서만 쓴다.
// 변경 내역 표(regulation_changes)는 품목 칸이 하나(item_no)라 품목이 여럿인 줄(반덤핑·관보 반덤핑·매점매석)은 첫 품목만 저장한다.
// 저장하는 곳들이 줄 객체를 펼쳐 그대로 넣으므로(`{ ...c }`) 칸을 더하지 않고, 이번 실행 동안만 객체 옆에 품목 목록을 적어 둔다(WeakMap, migration 없음).
// 국내 메일은 이번 실행에서 만든 줄 객체만 거르므로(run-check.ts allChanges) DB 에서 다시 읽는 줄은 없다.

const ITEMS = new WeakMap<object, readonly number[]>();

/** 줄 객체에 걸린 품목 전체를 적어 두고 그 객체를 그대로 돌려준다(품목이 하나 이하면 적지 않는다: item_no 로 충분) */
export function withChangeItems<T extends object>(change: T, itemNos: readonly number[]): T {
  const nos = [...new Set(itemNos.filter((n) => Number.isInteger(n) && n > 0))];
  if (nos.length > 1) ITEMS.set(change, nos);
  return change;
}

/** 줄에 걸린 품목 번호 전체(적어 둔 것이 없으면 item_no 하나, 없으면 빈 목록) */
export function changeItemNos(change: { item_no: number | null }): number[] {
  const nos = ITEMS.get(change);
  if (nos) return [...nos];
  return change.item_no == null ? [] : [change.item_no];
}

/** 메일에 넣을지: 관련 품목이 없으면 넣고, 있으면 그중 하나라도 알림이 켜져 있으면 넣는다(모두 꺼졌을 때만 뺀다. 해외 문서와 같은 규칙) */
export function changeAlertsOn(change: { item_no: number | null }, alertsOff: ReadonlySet<number>): boolean {
  const nos = changeItemNos(change);
  return nos.length === 0 || nos.some((n) => !alertsOff.has(n));
}
