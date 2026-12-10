/**
 * 한 개찰에서 가장 낮게 쓴 업체. 개찰 결과 상세에서 개찰 1순위와 다를 때 보여 준다.
 * DB를 부르지 않는 함수만 둔다.
 *
 * 개찰 1순위는 유효한 투찰 가운데 가장 낮은 것이고, 가장 낮게 쓴 업체는 무효 투찰까지 넣고 고른다.
 * 낙찰하한선 미달은 넣는다. 스스로 물린 투찰(전자입찰취소신청)은 넣지 않는다.
 */

export type LowestCandidate = { seq: number; rank: number | null; bid_amount: number | null; remark: string | null };

/** 가장 낮게 쓴 업체를 고를 때 빼는 비고 */
export const WITHDRAWN_REMARK = "전자입찰취소신청";

export type LowestBid<T> = {
  bid: T;
  /** 같은 금액을 쓴 업체 수(자신 포함) */
  tied: number;
  /** 가장 낮게 쓴 업체 가운데 개찰 1순위가 있으면 true */
  isFirst: boolean;
};

/** 금액이 가장 낮은 투찰. 금액이 같으면 순위표에서 앞선 줄을 쓴다. 고를 투찰이 없으면 null */
export function pickLowestBid<T extends LowestCandidate>(rows: T[]): LowestBid<T> | null {
  const candidates = rows
    .filter((row) => row.bid_amount !== null && row.bid_amount > 0 && row.remark !== WITHDRAWN_REMARK)
    .sort((a, b) => (a.bid_amount as number) - (b.bid_amount as number) || a.seq - b.seq);
  if (candidates.length === 0) return null;
  const tied = candidates.filter((row) => row.bid_amount === candidates[0].bid_amount);
  // 같은 금액에 개찰 1순위가 있으면 그 줄을 대표로 쓴다.
  const first = tied.find((row) => row.rank === 1);
  return { bid: first ?? tied[0], tied: tied.length, isFirst: !!first };
}

/** 가장 낮은 금액이 개찰 1순위 금액의 이 비율에 못 미치면 잘못 적은 투찰로 의심한다 */
const ODD_LOWEST_RATIO = 0.5;

/** 가장 낮은 금액이 개찰 1순위 금액보다 지나치게 낮으면 true. 자릿수를 빠뜨린 투찰 같은 경우다. */
export function isOddLowest(lowestAmount: number | null, firstAmount: number | null | undefined): boolean {
  if (lowestAmount === null || !firstAmount || firstAmount <= 0) return false;
  return lowestAmount < firstAmount * ODD_LOWEST_RATIO;
}

/** 낙찰하한율이 있는 입찰인지. 공고에 적힌 값으로만 본다. */
export function hasAwardFloor(rate: number | null | undefined): boolean {
  return typeof rate === "number" && rate > 0;
}
