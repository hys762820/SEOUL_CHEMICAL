import type { PriceInput } from "./price";

/**
 * 공고의 구매 대상 품목(bid_notice_items). DB를 부르지 않는 함수만 둔다.
 *
 * 품목이 여러 개인 공고는 두 가지다.
 * - 나눠 입찰: 품목마다 입찰 분류가 달라 낙찰자와 낙찰 금액이 따로 나온다. 품목별 단가를 정확히 알 수 있다.
 * - 묶음 입찰: 여러 품목을 한 번에 입찰해 낙찰 금액이 하나다. 품목별 낙찰 단가는 알 수 없다.
 */

export type NoticeItemRow = {
  notice_no: string;
  notice_ord: string;
  bid_class_no: string;
  seq: number;
  item_no: string | null;
  item_name: string | null;
  spec: string | null;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  delivery_place: string | null;
  matched_item_id: number | null;
};

export const NOTICE_ITEM_COLUMNS = "notice_no, notice_ord, bid_class_no, seq, item_no, item_name, spec, quantity, unit, unit_price, delivery_place, matched_item_id";

/** 나눠 입찰한 공고인지. 입찰 분류가 둘 이상이면 그렇다. */
export function isSplitBid(items: NoticeItemRow[]): boolean {
  return new Set(items.map((item) => item.bid_class_no)).size > 1;
}

/** 나눠 입찰한 공고에서 이 입찰 분류가 품목 하나만 다루면 그 품목. 아니면 null. */
export function lotItem(items: NoticeItemRow[], bidClassNo: string): NoticeItemRow | null {
  if (!isSplitBid(items)) return null;
  const mine = items.filter((item) => item.bid_class_no === bidClassNo);
  return mine.length === 1 ? mine[0] : null;
}

/** 공고의 계산 값을 그 품목 하나의 값으로 바꾼다. 부가세 비율은 공고 것을 그대로 쓴다. */
export function lotPriceInput(base: PriceInput, item: NoticeItemRow): PriceInput {
  return { ...base, budgetAmount: null, quantity: item.quantity, unit: item.unit, unitPrice: item.unit_price, itemCount: 1, confirmedTons: null };
}

/** 낙찰·투찰 금액을 톤당 단가로 바꿀 때 쓸 값. 나눠 입찰한 공고면 그 분류의 품목 기준이다. */
export function bidPriceInput(base: PriceInput, items: NoticeItemRow[], bidClassNo: string): { input: PriceInput; lot: NoticeItemRow | null } {
  const lot = lotItem(items, bidClassNo);
  return { input: lot ? lotPriceInput(base, lot) : base, lot };
}
