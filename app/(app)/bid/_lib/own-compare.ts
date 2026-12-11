import { getBidTonPrice, isUnitAmount, type PriceInput } from "./price";

/**
 * 우리 투찰과 낙찰 업체 투찰의 비교. 개찰 결과 상세에서 쓴다.
 * DB를 부르지 않는 함수만 둔다.
 *
 * 견주는 값은 셋 중 하나다. 두 금액이 같은 기준일 때만 견준다.
 * - ton: 톤당 단가(부가세 제외). 톤수를 아는 공고
 * - unit: 단가. 단가로 투찰하는데 톤수를 모르는 공고
 * - amount: 투찰금액. 톤수를 모르는 총액 공고
 */

export type CompareBasis = "ton" | "unit" | "amount";

export type BidValue = {
  basis: CompareBasis;
  value: number;
  /** 투찰금액 칸의 값이 총액이 아니라 단가이면 true */
  amountIsUnit: boolean;
};

/** 투찰금액을 견줄 값으로 바꾼다. 금액이 없으면 null */
export function bidValue(amount: number | null, input: PriceInput | null): BidValue | null {
  if (amount === null || amount <= 0) return null;
  if (!input) return { basis: "amount", value: amount, amountIsUnit: false };
  const ton = getBidTonPrice(amount, input);
  if (ton.withoutVat !== null) return { basis: "ton", value: ton.withoutVat, amountIsUnit: ton.isUnitBid };
  const unit = isUnitAmount(amount, input) === true;
  return { basis: unit ? "unit" : "amount", value: amount, amountIsUnit: unit };
}

export type ComparedBid = { rank: number | null; amount: number | null; rate: number | null; name: string | null };

export type OwnComparison =
  | { kind: "none"; reason: string }
  | {
      /** won: 우리가 낙찰해 다음 순위와 견줌. lost: 낙찰 업체와 견줌 */
      kind: "won" | "lost";
      other: ComparedBid;
      basis: CompareBasis;
      amountIsUnit: boolean;
      mineValue: number;
      otherValue: number;
      /** 우리 값 - 상대 값. 양수면 우리가 더 높게 냈다 */
      diff: number;
      /** 투찰금액 칸의 차이(총액끼리 또는 단가끼리) */
      amountDiff: number;
      /** 투찰률 차이(%p). 한쪽이라도 투찰률이 없으면 null */
      rateDiff: number | null;
      /** 두 금액이 지나치게 달라 한쪽이 잘못 적혔을 수 있으면 true */
      odd: boolean;
    };

/** 두 금액이 이 비율 넘게 다르면 한쪽 금액이 잘못 적힌 것으로 의심한다 */
const ODD_DIFF_RATIO = 0.5;

export function compareOwnBid(args: {
  mine: Pick<ComparedBid, "amount" | "rate">;
  /** 낙찰자가 정해졌는지 */
  hasWinner: boolean;
  /** 우리가 낙찰자인지 */
  won: boolean;
  /** 견줄 상대. 우리가 낙찰했으면 다음 순위 업체, 아니면 낙찰 업체 */
  other: ComparedBid | null;
  input: PriceInput | null;
}): OwnComparison {
  const { mine, hasWinner, won, other, input } = args;
  if (!hasWinner) return { kind: "none", reason: "낙찰자가 없어 비교하지 않습니다." };
  if (!other) return { kind: "none", reason: won ? "다음 순위 업체가 없어 비교하지 않습니다." : "최종 낙찰자의 투찰금액을 받지 못해 비교하지 않습니다." };
  const mineValue = bidValue(mine.amount, input);
  const otherValue = bidValue(other.amount, input);
  if (!mineValue || !otherValue || mine.amount === null || other.amount === null) return { kind: "none", reason: "투찰금액이 없어 비교하지 않습니다." };
  if (mineValue.basis !== otherValue.basis || mineValue.amountIsUnit !== otherValue.amountIsUnit) {
    return { kind: "none", reason: "한쪽은 총액, 한쪽은 단가로 보여 비교하지 않습니다." };
  }
  return {
    kind: won ? "won" : "lost",
    other,
    basis: mineValue.basis,
    amountIsUnit: mineValue.amountIsUnit,
    mineValue: mineValue.value,
    otherValue: otherValue.value,
    diff: mineValue.value - otherValue.value,
    amountDiff: mine.amount - other.amount,
    rateDiff: mine.rate !== null && other.rate !== null ? mine.rate - other.rate : null,
    odd: Math.abs(mineValue.value / otherValue.value - 1) > ODD_DIFF_RATIO,
  };
}
