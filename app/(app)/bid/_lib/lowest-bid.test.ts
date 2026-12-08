import { describe, expect, it } from "vitest";
import { hasAwardFloor, isOddLowest, pickLowestBid } from "./lowest-bid";

const row = (seq: number, rank: number | null, bid_amount: number | null, remark: string | null = "정상") => ({ seq, rank, bid_amount, remark });

describe("pickLowestBid", () => {
  it("낙찰하한선 미달도 넣고 가장 낮은 금액을 고른다", () => {
    const found = pickLowestBid([row(1, 1, 9_500), row(2, 2, 9_600), row(3, null, 9_200, "낙찰하한선 미달")]);
    expect(found?.bid.seq).toBe(3);
    expect(found?.isFirst).toBe(false);
    expect(found?.tied).toBe(1);
  });

  it("스스로 물린 투찰은 넣지 않는다", () => {
    const found = pickLowestBid([row(1, 1, 9_500), row(2, null, 9_000, "전자입찰취소신청"), row(3, null, 9_200, "낙찰하한선 미달")]);
    expect(found?.bid.seq).toBe(3);
  });

  it("무효 투찰이 없으면 개찰 1순위가 가장 낮게 쓴 업체다", () => {
    const found = pickLowestBid([row(2, 2, 9_600), row(1, 1, 9_500)]);
    expect(found?.bid.seq).toBe(1);
    expect(found?.isFirst).toBe(true);
  });

  it("금액이 같으면 개찰 1순위를 대표로 쓰고 같은 금액의 수를 센다", () => {
    const found = pickLowestBid([row(1, null, 9_500, "낙찰하한선 미달"), row(2, 1, 9_500), row(3, 2, 9_700)]);
    expect(found?.bid.seq).toBe(2);
    expect(found?.isFirst).toBe(true);
    expect(found?.tied).toBe(2);
  });

  it("금액이 같고 개찰 1순위가 없으면 순위표에서 앞선 줄을 쓴다", () => {
    const found = pickLowestBid([row(5, null, 9_000, "낙찰하한선 미달"), row(4, null, 9_000, "낙찰하한선 미달"), row(1, 1, 9_500)]);
    expect(found?.bid.seq).toBe(4);
    expect(found?.tied).toBe(2);
  });

  it("금액이 없거나 0인 줄은 넣지 않는다", () => {
    expect(pickLowestBid([row(1, null, null), row(2, null, 0)])).toBeNull();
    expect(pickLowestBid([row(1, null, 0), row(2, 1, 9_500)])?.bid.seq).toBe(2);
  });

  it("비고가 비어 있는 줄도 후보다", () => {
    expect(pickLowestBid([row(1, 1, 9_500, null)])?.bid.seq).toBe(1);
  });

  it("줄이 없으면 null", () => {
    expect(pickLowestBid([])).toBeNull();
  });
});

describe("isOddLowest", () => {
  it("개찰 1순위 금액의 절반에 못 미치면 의심한다", () => {
    expect(isOddLowest(2_400, 25_000)).toBe(true);
    expect(isOddLowest(24_000, 25_000)).toBe(false);
  });

  it("견줄 금액이 없으면 의심하지 않는다", () => {
    expect(isOddLowest(null, 25_000)).toBe(false);
    expect(isOddLowest(2_400, null)).toBe(false);
    expect(isOddLowest(2_400, 0)).toBe(false);
  });
});

describe("hasAwardFloor", () => {
  it("공고에 하한율이 적혀 있을 때만 true", () => {
    expect(hasAwardFloor(87.745)).toBe(true);
    expect(hasAwardFloor(null)).toBe(false);
    expect(hasAwardFloor(undefined)).toBe(false);
    expect(hasAwardFloor(0)).toBe(false);
  });
});
