import { describe, expect, it } from "vitest";
import { bidValue, compareOwnBid } from "./own-compare";
import type { PriceInput } from "./price";

// 250톤, 과세(부가세 10%), 추정단가 없음
const tons250: PriceInput = { budgetAmount: 33_000_000, estimatedPrice: 30_000_000, vatAmount: 3_000_000, quantity: 250, unit: "톤", unitPrice: null, itemCount: 1 };
// 톤수를 모르는 공고(1식)
const lump: PriceInput = { budgetAmount: 33_000_000, estimatedPrice: 30_000_000, vatAmount: 3_000_000, quantity: 1, unit: "식", unitPrice: null, itemCount: 1 };
// kg 단가로 투찰하는 공고. 추정단가 500원/kg
const unitKg: PriceInput = { budgetAmount: 50_000_000, estimatedPrice: 45_454_545, vatAmount: 4_545_455, quantity: 100_000, unit: "kg", unitPrice: 500, itemCount: 1 };
// 단가로 투찰하는데 톤수를 모르는 공고. 예산 칸에 단가가 적혀 있다
const unitNoTons: PriceInput = { budgetAmount: 5_000, estimatedPrice: null, vatAmount: null, quantity: 10_000, unit: "포", unitPrice: null, itemCount: 1 };

const winner = (amount: number | null, rate: number | null = 88, rank: number | null = 1) => ({ rank, amount, rate, name: "A-1" });

describe("bidValue", () => {
  it("톤수를 알면 톤당 단가(부가세 제외)", () => {
    const value = bidValue(29_823_750, tons250);
    expect(value?.basis).toBe("ton");
    expect(value?.amountIsUnit).toBe(false);
    expect(value?.value).toBeCloseTo(108_450, 5);
  });
  it("톤수를 모르면 투찰금액", () => {
    expect(bidValue(29_823_750, lump)).toEqual({ basis: "amount", value: 29_823_750, amountIsUnit: false });
  });
  it("kg 단가 투찰은 톤당 단가로 바꾼다", () => {
    const value = bidValue(440, unitKg);
    expect(value?.basis).toBe("ton");
    expect(value?.amountIsUnit).toBe(true);
    expect(Math.round(value!.value)).toBe(400_000);
  });
  it("단가 투찰인데 톤수를 모르면 단가", () => {
    expect(bidValue(4_445, unitNoTons)).toEqual({ basis: "unit", value: 4_445, amountIsUnit: true });
  });
  it("공고 정보가 없으면 투찰금액", () => {
    expect(bidValue(1_000, null)).toEqual({ basis: "amount", value: 1_000, amountIsUnit: false });
  });
  it("금액이 없으면 null", () => {
    expect(bidValue(null, tons250)).toBeNull();
    expect(bidValue(0, tons250)).toBeNull();
  });
});

describe("compareOwnBid", () => {
  it("낙찰 업체와 톤당 단가로 견준다", () => {
    const got = compareOwnBid({ mine: { amount: 29_823_750, rate: 89.01 }, hasWinner: true, won: false, other: winner(29_485_500), input: tons250 });
    expect(got.kind).toBe("lost");
    if (got.kind === "none") throw new Error("비교해야 한다");
    expect(got.basis).toBe("ton");
    expect(Math.round(got.mineValue)).toBe(108_450);
    expect(Math.round(got.otherValue)).toBe(107_220);
    expect(Math.round(got.diff)).toBe(1_230);
    expect(got.amountDiff).toBe(338_250);
    expect(got.rateDiff).toBeCloseTo(1.01, 5);
    expect(got.odd).toBe(false);
  });
  it("우리가 더 낮게 냈으면 차이가 음수", () => {
    const got = compareOwnBid({ mine: { amount: 29_000_000, rate: 87.5 }, hasWinner: true, won: false, other: winner(29_485_500), input: tons250 });
    if (got.kind === "none") throw new Error("비교해야 한다");
    expect(got.diff).toBeLessThan(0);
    expect(got.amountDiff).toBe(-485_500);
    expect(got.rateDiff).toBeCloseTo(-0.5, 5);
  });
  it("톤수를 모르면 투찰금액으로 견준다", () => {
    const got = compareOwnBid({ mine: { amount: 33_940_000, rate: 88.75 }, hasWinner: true, won: false, other: winner(33_837_000, 88.48, 3), input: lump });
    if (got.kind === "none") throw new Error("비교해야 한다");
    expect(got.basis).toBe("amount");
    expect(got.diff).toBe(103_000);
  });
  it("단가 투찰은 단가끼리 견준다", () => {
    const got = compareOwnBid({ mine: { amount: 4_445, rate: 88.9 }, hasWinner: true, won: false, other: winner(4_410, 88.1), input: unitNoTons });
    if (got.kind === "none") throw new Error("비교해야 한다");
    expect(got.basis).toBe("unit");
    expect(got.amountIsUnit).toBe(true);
    expect(got.diff).toBe(35);
  });
  it("우리가 낙찰했으면 다음 순위와 견준다", () => {
    const got = compareOwnBid({ mine: { amount: 26_950_000, rate: 88.02 }, hasWinner: true, won: true, other: winner(27_098_500, 88.2, 2), input: tons250 });
    expect(got.kind).toBe("won");
    if (got.kind === "none") throw new Error("비교해야 한다");
    expect(Math.round(got.diff)).toBe(-540);
  });
  it("낙찰자가 없으면 비교하지 않는다", () => {
    expect(compareOwnBid({ mine: { amount: 1, rate: 1 }, hasWinner: false, won: false, other: winner(1), input: tons250 }).kind).toBe("none");
  });
  it("상대 투찰이 없으면 비교하지 않는다", () => {
    expect(compareOwnBid({ mine: { amount: 1, rate: 1 }, hasWinner: true, won: false, other: null, input: tons250 }).kind).toBe("none");
    expect(compareOwnBid({ mine: { amount: 1, rate: 1 }, hasWinner: true, won: true, other: null, input: tons250 }).kind).toBe("none");
    expect(compareOwnBid({ mine: { amount: 29_000_000, rate: 1 }, hasWinner: true, won: false, other: winner(null), input: tons250 }).kind).toBe("none");
  });
  it("한쪽은 단가, 한쪽은 총액으로 보이면 비교하지 않는다", () => {
    // 추정단가 500원의 1.5배(750원) 이하는 단가, 넘으면 총액으로 본다
    const got = compareOwnBid({ mine: { amount: 440, rate: 88 }, hasWinner: true, won: false, other: winner(44_000_000), input: unitKg });
    expect(got.kind).toBe("none");
  });
  it("투찰률이 한쪽에 없으면 투찰률 차이는 null", () => {
    const got = compareOwnBid({ mine: { amount: 29_823_750, rate: null }, hasWinner: true, won: false, other: winner(29_485_500), input: tons250 });
    if (got.kind === "none") throw new Error("비교해야 한다");
    expect(got.rateDiff).toBeNull();
  });
  it("두 금액이 지나치게 다르면 표시한다", () => {
    const got = compareOwnBid({ mine: { amount: 60_000_000, rate: 180 }, hasWinner: true, won: false, other: winner(29_485_500), input: tons250 });
    if (got.kind === "none") throw new Error("비교해야 한다");
    expect(got.odd).toBe(true);
  });
});
