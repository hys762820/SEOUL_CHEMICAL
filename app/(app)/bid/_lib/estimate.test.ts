import { describe, expect, it } from "vitest";
import { estimateByFloor, noFloorGroup, referenceRange } from "./estimate";

const floorPoint = (n: number, ratio: number, over: Partial<{ itemId: number; floorRate: number; hasFloor: boolean }> = {}) => ({
  noticeNo: `N${n}`,
  itemId: 1,
  floorRate: 88,
  hasFloor: true,
  noticeTonPrice: 200_000,
  tonPrice: Math.round(200_000 * ratio),
  ...over,
});

describe("estimateByFloor", () => {
  it("가운데 값은 추정 톤당 단가 × 하한율이다", () => {
    const history = [0.875, 0.878, 0.88, 0.882, 0.886].map((ratio, n) => floorPoint(n, ratio));
    const result = estimateByFloor(250_000, 88, history, { itemId: 1 });
    expect(result.center).toBe(220_000);
    expect(result.scope).toBe("item");
    expect(result.low).toBeGreaterThan(218_000);
    expect(result.high).toBeLessThan(222_000);
  });

  it("같은 품목 근거가 모자라면 다른 품목의 같은 하한율을 쓰고, 그래도 모자라면 범위를 내지 않는다", () => {
    const others = [0.88, 0.88, 0.88, 0.88, 0.88].map((ratio, n) => floorPoint(n, ratio, { itemId: 2 }));
    expect(estimateByFloor(250_000, 88, others, { itemId: 1 }).scope).toBe("all");
    const otherRate = others.map((point) => ({ ...point, floorRate: 84.245 }));
    const none = estimateByFloor(250_000, 88, otherRate, { itemId: 1 });
    expect(none.scope).toBe("none");
    expect(none.low).toBeNull();
  });

  it("하한율 없는 점과 이 공고 자신은 근거에서 뺀다", () => {
    const history = [...[1, 2, 3, 4].map((n) => floorPoint(n, 0.88)), floorPoint(5, 0.6, { hasFloor: false })];
    expect(estimateByFloor(250_000, 88, history, { itemId: 1 }).scope).toBe("none");
    expect(estimateByFloor(250_000, 88, [...history, floorPoint(6, 0.88)], { itemId: 1, excludeNoticeNo: "N6" }).scope).toBe("none");
  });
});

describe("referenceRange", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const point = (n: number, daysAgo: number, awardMethod: string, tonPrice = 100_000) => ({
    noticeNo: `R${n}`,
    itemId: 3,
    hasFloor: false,
    awardMethod,
    basis: "award" as const,
    tonPrice,
    openedAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
  });

  it("같은 낙찰방법의 최근 3개월을 쓰고, 모자라면 6개월로 넓힌다", () => {
    const recent = [10, 20, 30, 40, 50].map((days, n) => point(n, days, "희망수량경쟁-희망수량경쟁"));
    expect(referenceRange(recent, { itemId: 3, awardMethod: "희망수량경쟁", now }).months).toBe(3);
    const older = [10, 20, 120, 130, 140].map((days, n) => point(n, days, "희망수량경쟁"));
    const wide = referenceRange(older, { itemId: 3, awardMethod: "희망수량경쟁", now });
    expect(wide.months).toBe(6);
    expect(wide.stats?.count).toBe(5);
  });

  it("다른 낙찰방법은 섞지 않는다", () => {
    const mixed = [...[1, 2, 3].map((n) => point(n, 10, "희망수량경쟁")), ...[4, 5, 6].map((n) => point(n, 10, "수의시담"))];
    const result = referenceRange(mixed, { itemId: 3, awardMethod: "희망수량경쟁", now });
    expect(result.stats?.count).toBe(3);
    expect(result.stats?.enough).toBe(false);
  });

  it("낙찰방법 이름은 '-' 앞부분으로 묶는다", () => {
    expect(noFloorGroup("희망수량경쟁입찰-희망수량")).toBe("희망수량경쟁");
    expect(noFloorGroup("수의시담-수의시담")).toBe("수의시담");
    expect(noFloorGroup(null)).toBe("낙찰방법 모름");
  });
});
