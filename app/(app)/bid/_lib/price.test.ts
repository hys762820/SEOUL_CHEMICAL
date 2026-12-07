import { describe, expect, it } from "vitest";
import { isUnitAmount, type PriceInput } from "./price";

/** 꾸민 값. 실제 공고의 금액이 아니다. */
const base: PriceInput = { budgetAmount: 110_000_000, estimatedPrice: 100_000_000, vatAmount: 10_000_000, quantity: 1000, unit: "톤", unitPrice: 100_000, itemCount: 1, confirmedTons: null };

describe("투찰 금액이 단위당 단가인지", () => {
  it("톤으로 계산되는 공고는 톤당 단가 계산의 판별을 따른다", () => {
    expect(isUnitAmount(95_000, base)).toBe(true);
    expect(isUnitAmount(96_000_000, base)).toBe(false);
  });
  it("1식 공고는 배정예산과 견준다", () => {
    const lump = { ...base, quantity: 1, unit: "식", unitPrice: 100_000_000 };
    expect(isUnitAmount(120_000, lump)).toBe(true);
    expect(isUnitAmount(96_000_000, lump)).toBe(false);
  });
  it("포 단위 공고는 추정단가와 견준다", () => {
    const bags = { ...base, quantity: 5000, unit: "포", unitPrice: 20_000 };
    expect(isUnitAmount(18_000, bags)).toBe(true);
    expect(isUnitAmount(96_000_000, bags)).toBe(false);
  });
  it("가릴 값이 없으면 모른다고 한다", () => {
    expect(isUnitAmount(96_000_000, { ...base, quantity: 1, unit: "식", unitPrice: null, budgetAmount: null })).toBe(null);
    expect(isUnitAmount(null, base)).toBe(null);
    expect(isUnitAmount(40_000_000, { ...base, quantity: 1, unit: "식", unitPrice: null })).toBe(null);
  });
});
