import { describe, expect, it } from "vitest";
import { splitByWeight, tripQuoteShares } from "../freight";
import type { OrderRow, Stop } from "../types";

// 가짜 견적·금액만 쓴다.
const order = (quoteNo: string, row: number, bags: number): OrderRow => ({
  row, quoteNo, receivedAt: "2026-11-10", orderedAt: "", deliveryDate: "", timeText: "", item: "가짜", unitRaw: "20", unitKg: 20, bags, apartment: "A-1",
  regionText: "", address: "가짜로 1", unloadMethod: "수작업", unloadPlace: "", specialNote: "", remark: "", ordered: false,
});
const stop = (id: string, orders: OrderRow[], weightKg: number): Stop => ({
  id, apartment: id, address: "", regionText: "", orders, weightKg,
  unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30, coord: null, regionId: "r",
  regionFixed: false, weightFixed: false, geocoded: true, issues: [],
  sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
});

describe("운반비 나누기 (한 차 물량 비율, 원 단위)", () => {
  it("합이 정확히 맞고, 끝전은 무게가 가장 큰 견적에 붙는다", () => {
    const r = splitByWeight(100_000, [{ key: "Q-1", kg: 1000 }, { key: "Q-2", kg: 2200 }, { key: "Q-3", kg: 1000 }]);
    expect(r["Q-1"] + r["Q-2"] + r["Q-3"]).toBe(100_000);
    expect(r["Q-1"]).toBe(23_809);
    expect(r["Q-3"]).toBe(23_809);
    expect(r["Q-2"]).toBe(52_382);
  });

  it("무게가 모두 0이면 똑같이 나눈다", () => {
    const r = splitByWeight(1000, [{ key: "a", kg: 0 }, { key: "b", kg: 0 }, { key: "c", kg: 0 }]);
    expect(Object.values(r).reduce((a, b) => a + b, 0)).toBe(1000);
    expect(r.b).toBe(333);
  });

  it("빈 노선은 빈 결과", () => {
    expect(splitByWeight(1000, [])).toEqual({});
  });

  it("한 아파트의 견적 여러 개는 견적별 무게로, 나뉜 배송지는 실린 조각만큼", () => {
    const s = stop("A-1", [order("Q-1", 4, 50), order("Q-2", 5, 150)], 4000); // 1톤 + 3톤
    const shares = tripQuoteShares({ stops: [{ stopId: "A-1", pieceKg: 2000 }] }, { "A-1": s });
    expect(shares).toEqual([
      { quoteNo: "Q-1", apartment: "A-1", kg: 500 },
      { quoteNo: "Q-2", apartment: "A-1", kg: 1500 },
    ]);
  });
});
