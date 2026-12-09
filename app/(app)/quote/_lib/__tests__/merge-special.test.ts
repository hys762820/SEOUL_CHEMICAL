import { describe, expect, it } from "vitest";
import { mergeSpecialIntoMemo } from "../receipt";

describe("mergeSpecialIntoMemo: 특이사항을 비고로 합친다", () => {
  it("특이사항이 없으면 그대로", () => {
    const input = { specialNote: "", memo: "메모" };
    expect(mergeSpecialIntoMemo(input)).toBe(input);
  });
  it("특이사항을 비고 앞에 ' / '로 붙이고 특이사항은 비운다", () => {
    expect(mergeSpecialIntoMemo({ specialNote: " 오전 배송 ", memo: "메모" })).toEqual({ specialNote: "", memo: "오전 배송 / 메모" });
  });
  it("비고가 비어 있으면 특이사항만", () => {
    expect(mergeSpecialIntoMemo({ specialNote: "오전 배송", memo: "" })).toEqual({ specialNote: "", memo: "오전 배송" });
  });
  it("예전 임시저장처럼 특이사항 칸이 없어도 된다", () => {
    expect(mergeSpecialIntoMemo({ memo: "메모" })).toEqual({ memo: "메모" });
  });
  it("비고에 같은 말이 있으면 한 번만", () => {
    expect(mergeSpecialIntoMemo({ specialNote: "없음", memo: "없음" })).toEqual({ specialNote: "", memo: "없음" });
  });
});
