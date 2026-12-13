// 알림 끈 품목을 "우리 업데이트"에서 빼는 규칙 한 곳(2026-12-13 담당자 결정). 메일·카드·목록(변경 내역·예고·해외)·일정·홈이 같이 쓴다.
// 관련 품목이 있고 그 품목이 모두 꺼졌을 때만 뺀다. 하나라도 켜져 있거나, 모든 품목에 걸리거나, 관련 품목이 없으면 남는다.
// 기준을 찾아보는 곳("현재 적용 규제" 탭, 감시 중인 법령 보기)에는 쓰지 않는다.

import { AD_GROUP_NAME } from "./antidumping-view";
import { changeItemNos } from "./change-items";
import type { LawItems } from "./change-words";
import { GAZETTE_AD_FIELD, GAZETTE_CORRECTION_FIELD, GAZETTE_SUPPLY_FIELD, gazetteLawName } from "./gazette-view";
import { isSupplyField } from "./supply-view";

type Off = ReadonlySet<number>;
type LawItemsMap = ReadonlyMap<string, LawItems>;

/** 관련 품목(번호)이 있고 모두 알림이 꺼졌는지 */
export const allAlertsOff = (nos: readonly number[], off: Off): boolean => nos.length > 0 && nos.every((no) => off.has(Number(no)));

/** 법령의 관련 품목이 모두 꺼졌는지(모든 품목 법령은 아님) */
export const lawAlertsOff = (li: Pick<LawItems, "all" | "items"> | null | undefined, off: Off): boolean =>
  Boolean(li && !li.all && allAlertsOff(li.items.map((i) => i.no), off));

export type ChangeRef = { source: string; item_no: number | null; name_ko: string | null; field: string };

/** 변경 내역 한 줄을 빼야 하는지. DB 줄과 이번 실행에서 만든 줄(change-items.ts 에 품목 전체를 적어 둔 것) 모두 */
export function changeAlertsOff(c: ChangeRef, off: Off, lawItems: LawItemsMap | undefined): boolean {
  if (off.size === 0) return false;
  const nos = changeItemNos(c);
  if (c.source !== "law" || nos.length > 1) return allAlertsOff(nos, off);
  if (nos.length === 1) {
    // 반덤핑·매점매석 줄은 품목이 여럿이어도 DB 에 첫 품목만 남는다. 같은 묶음의 관련 품목도 모두 꺼졌을 때만 뺀다
    const group = !lawItems
      ? []
      : c.field === GAZETTE_AD_FIELD || c.field.startsWith("덤핑방지관세")
        ? [lawItems.get(AD_GROUP_NAME)]
        : c.field === GAZETTE_SUPPLY_FIELD || isSupplyField(c.field)
          ? [...lawItems].filter(([name]) => /매점매석|긴급수급/.test(name)).map(([, li]) => li)
          : [];
    return group.every((li) => !li?.all) && allAlertsOff([...nos, ...group.flatMap((li) => li?.items.map((i) => i.no) ?? [])], off);
  }
  const law = c.field === GAZETTE_CORRECTION_FIELD ? gazetteLawName(c.name_ko ?? "") : c.name_ko;
  return lawAlertsOff(lawItems?.get(law ?? ""), off);
}

/** 예고 한 줄을 빼야 하는지: 예고한 법령의 관련 품목 + 본문에 나온 품목 */
export function noticeAlertsOff(n: { lawName?: string; mentionNos?: readonly number[] }, off: Off, lawItems: LawItemsMap | undefined): boolean {
  if (off.size === 0) return false;
  const li = lawItems?.get(n.lawName ?? "");
  return !li?.all && allAlertsOff([...(li?.items.map((i) => i.no) ?? []), ...(n.mentionNos ?? [])], off);
}
