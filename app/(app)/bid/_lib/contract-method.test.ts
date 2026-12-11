import { describe, expect, it } from "vitest";
import { methodGroupOf, parseMethodGroup, pickByMethod } from "./contract-method";

describe("methodGroupOf", () => {
  it("수의계약은 수의, 나머지 계약방법은 경쟁입찰로 묶는다", () => {
    expect(methodGroupOf("수의계약")).toBe("private");
    expect(methodGroupOf("제한경쟁")).toBe("open");
    expect(methodGroupOf("일반경쟁")).toBe("open");
    expect(methodGroupOf("지명경쟁")).toBe("open");
  });

  it("계약방법이 비어 있으면 어느 쪽도 아니다", () => {
    expect(methodGroupOf(null)).toBeNull();
    expect(methodGroupOf(undefined)).toBeNull();
    expect(methodGroupOf("  ")).toBeNull();
  });
});

describe("parseMethodGroup", () => {
  it("모르는 값이면 전체다", () => {
    expect(parseMethodGroup("private").value).toBe("private");
    expect(parseMethodGroup("open").value).toBe("open");
    expect(parseMethodGroup("").value).toBe("all");
    expect(parseMethodGroup("x").value).toBe("all");
  });
});

describe("pickByMethod", () => {
  const points = [
    { id: 1, contractMethod: "수의계약" },
    { id: 2, contractMethod: "제한경쟁" },
    { id: 3, contractMethod: "일반경쟁" },
    { id: 4, contractMethod: null },
  ];

  it("전체는 계약방법이 빈 점까지 모두 돌려준다", () => {
    expect(pickByMethod(points, "all")).toHaveLength(4);
  });

  it("구분을 고르면 그 구분의 점만 남고, 계약방법이 빈 점은 빠진다", () => {
    expect(pickByMethod(points, "private").map((p) => p.id)).toEqual([1]);
    expect(pickByMethod(points, "open").map((p) => p.id)).toEqual([2, 3]);
  });
});
