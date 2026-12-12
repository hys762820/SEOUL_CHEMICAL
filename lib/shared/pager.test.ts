import { describe, expect, it } from "vitest";
import { pageItems } from "./pager";

describe("pageItems", () => {
  it("쪽이 5개 이하면 전부", () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("앞쪽: 1 2 3 4 5 … 끝", () => {
    expect(pageItems(1, 8)).toEqual([1, 2, 3, 4, 5, null, 8]);
    expect(pageItems(3, 13)).toEqual([1, 2, 3, 4, 5, null, 13]);
  });

  it("가운데: 1 … 앞 지금 뒤 … 끝", () => {
    expect(pageItems(6, 13)).toEqual([1, null, 5, 6, 7, null, 13]);
  });

  it("뒤쪽: 1 … 끝 다섯 개", () => {
    expect(pageItems(13, 13)).toEqual([1, null, 9, 10, 11, 12, 13]);
    expect(pageItems(11, 13)).toEqual([1, null, 9, 10, 11, 12, 13]);
  });

  it("빠진 번호가 하나여도 늘 …(규제 규칙 그대로)", () => {
    expect(pageItems(1, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pageItems(4, 7)).toEqual([1, null, 3, 4, 5, null, 7]);
  });
});
