// 111단계: 홈 "다가오는 기한" 의견 마감 줄 → 그 예고 줄을 바로 여는 주소
import { describe, expect, it } from "vitest";
import { noticeHref, parseView } from "./view";

describe("noticeHref", () => {
  it("변경 내역 탭 · 구분 예고 · 기간 전체 · 그 줄(sel)", () => {
    const href = noticeHref(parseView({}), 42);
    expect(href).toBe("/regulation?period=all&kind=notice&sel=42");
    const v = parseView(Object.fromEntries(new URL(`http://x${href}`).searchParams));
    expect([v.tab, v.kind, v.period, v.sel, v.lawWatch]).toEqual(["changes", "notice", "all", "42", false]);
  });
});
