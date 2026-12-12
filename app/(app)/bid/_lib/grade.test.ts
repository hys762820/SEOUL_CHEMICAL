import { describe, expect, it } from "vitest";
import { concentrationOf, gradeOf, isGradedItem } from "./grade";

describe("gradeOf", () => {
  it("공고명이나 규격의 농도로 구간을 정한다", () => {
    expect(gradeOf(["A-1 정수장 가성소다(4.5%) 구매"])).toBe("low");
    expect(gradeOf(["수처리 약품 구매", "NaOH 25% 이상"])).toBe("mid");
    expect(gradeOf(["가성소다 48% 단가계약"])).toBe("high");
    expect(gradeOf(["가성소다 구매", null])).toBe("unknown");
  });

  it("1~60% 밖의 값은 농도로 보지 않는다", () => {
    expect(concentrationOf("낙찰하한율 87.745% 가성소다 25%")).toBe(25);
    expect(concentrationOf("100% 국산")).toBeNull();
  });
});

describe("isGradedItem", () => {
  it("가성소다 무리만 농도로 나눈다", () => {
    expect(isGradedItem("가성소다")).toBe(true);
    expect(isGradedItem("수산화 나트륨")).toBe(true);
    expect(isGradedItem("염화칼슘")).toBe(false);
  });
});
