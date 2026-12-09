import { describe, expect, it } from "vitest";
import { historyFreight, loadOfItems, parseWon, shareKey, splitFreight } from "../freight";

const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

describe("splitFreight", () => {
  it("실은 무게 비율로 나누고 합이 총액과 같다", () => {
    const m = splitFreight(100000, [
      { key: "A-1", kg: 2000 },
      { key: "A-2", kg: 1000 },
    ]);
    expect(m.get("A-1")).toBe(66667);
    expect(m.get("A-2")).toBe(33333);
    expect(sum(m)).toBe(100000);
  });

  it("남는 원은 가장 많이 실은 곳에 붙는다", () => {
    const m = splitFreight(100000, [
      { key: "A-1", kg: 1000 },
      { key: "A-2", kg: 1000 },
      { key: "A-3", kg: 2500 },
    ]);
    expect(m.get("A-1")).toBe(22222);
    expect(m.get("A-2")).toBe(22222);
    expect(m.get("A-3")).toBe(55556);
    expect(sum(m)).toBe(100000);
  });

  it("원 단위 반올림: 반올림으로 넘친 돈은 큰 곳에서 뺀다", () => {
    const m = splitFreight(101, [{ key: "a", kg: 1 }, { key: "b", kg: 1 }]);
    expect(m.get("a")).toBe(50);
    expect(m.get("b")).toBe(51);
    expect(sum(m)).toBe(101);
  });

  it("10원 단위로 자르면 몫은 10원 단위, 나머지는 큰 곳", () => {
    const m = splitFreight(100000, [{ key: "a", kg: 1 }, { key: "b", kg: 1 }, { key: "c", kg: 1 }], { basis: "weight", unit: 10, remainder: "largest" });
    expect(m.get("b")).toBe(33330);
    expect(m.get("c")).toBe(33330);
    expect(m.get("a")).toBe(33340);
    expect(sum(m)).toBe(100000);
  });

  it("포대 개수 비율 (포대 수를 모르면 무게)", () => {
    const m = splitFreight(90000, [{ key: "a", kg: 2000, bags: 80 }, { key: "b", kg: 500, bags: 40 }], { basis: "bags", unit: 1, remainder: "largest" });
    expect(m.get("a")).toBe(60000);
    expect(m.get("b")).toBe(30000);
  });

  it("무게를 모두 모르면 똑같이, 총액 0이면 0", () => {
    expect([...splitFreight(30000, [{ key: "a", kg: 0 }, { key: "b", kg: 0 }]).values()]).toEqual([15000, 15000]);
    expect([...splitFreight(0, [{ key: "a", kg: 10 }]).values()]).toEqual([0]);
  });
});

describe("loadOfItems · parseWon", () => {
  it("품목·수량 글에서 무게와 포대 수", () => {
    expect(loadOfItems("제설제 25kg×60포, 제설제 톤백(1톤)×2개")).toEqual({ kg: 3500, bags: 62 });
    expect(loadOfItems("")).toEqual({ kg: 0, bags: 0 });
  });
  it("운반비 입력", () => {
    expect(parseWon("280,000원")).toBe(280000);
    expect(parseWon(" ")).toBeNull();
    expect(parseWon("abc")).toBeUndefined();
    expect(parseWon("-5")).toBeUndefined();
  });
});

describe("historyFreight", () => {
  const lock = (keys: string[][], kg: number[]) => ({ date: "2026-01-05", truckId: "t1", stops: keys.map((k, i) => ({ keys: k, pieceKg: kg[i] })) });

  it("하루 운행 둘을 합쳐 나누고, 못 내림·빠짐은 뺀다", () => {
    const routes = [
      { token: "r1", date: "2026-01-05", truckId: "t1", stops: [{ seq: 1, quoteNo: "Q-1", result: "done" }, { seq: 2, quoteNo: "Q-2", result: "failed" }] },
      { token: "r2", date: "2026-01-05", truckId: "t1", stops: [{ seq: 1, quoteNo: "Q-3", result: "auto" }, { seq: 2, quoteNo: "Q-4", result: "skipped" }] },
    ];
    const { share, total } = historyFreight(routes, () => 90000, [lock([["Q-1"], ["Q-2"]], [2000, 3000]), lock([["Q-3"], ["Q-4"]], [1000, 1000])]);
    expect(share.get(shareKey("r1", 1))).toBe(60000);
    expect(share.get(shareKey("r2", 1))).toBe(30000);
    expect(share.get(shareKey("r1", 2))).toBeUndefined();
    expect(total.get("r1")).toBe(90000);
    expect(total.get("r2")).toBe(90000);
  });

  it("같은 곳을 두 운행으로 나눠 가면 그 운행에 실은 양으로", () => {
    const routes = [
      { token: "r1", date: "2026-01-05", truckId: "t1", stops: [{ seq: 1, quoteNo: "Q-1", result: "done" }] },
      { token: "r2", date: "2026-01-05", truckId: "t1", stops: [{ seq: 1, quoteNo: "Q-1", result: "done" }, { seq: 2, quoteNo: "Q-2", result: "done" }] },
    ];
    const { share } = historyFreight(routes, () => 100000, [lock([["Q-1"]], [5000]), lock([["Q-1"], ["Q-2"]], [1000, 4000])]);
    expect(share.get(shareKey("r1", 1))).toBe(50000);
    expect(share.get(shareKey("r2", 1))).toBe(10000);
    expect(share.get(shareKey("r2", 2))).toBe(40000);
  });

  it("운반비를 안 넣은 날은 몫이 없다 · 확정 운행이 없으면 품목 글로", () => {
    const routes = [{ token: "r1", date: "2026-01-05", truckId: "t1", stops: [{ seq: 1, quoteNo: "Q-1", result: "done", items: "제설제 25kg×40포" }, { seq: 2, quoteNo: "Q-2", result: "done", items: "제설제 25kg×20포" }] }];
    expect(historyFreight(routes, () => undefined, []).share.size).toBe(0);
    const { share } = historyFreight(routes, () => 30000, []);
    expect(share.get(shareKey("r1", 1))).toBe(20000);
    expect(share.get(shareKey("r1", 2))).toBe(10000);
  });
});
