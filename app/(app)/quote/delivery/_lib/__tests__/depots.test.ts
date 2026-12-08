import { describe, expect, it } from "vitest";
import { applyDepots, depotIdFor, type DepotAt } from "../depots";
import type { Leg } from "../types";

// 가짜 창고 · 가짜 좌표만 쓴다
const A: DepotAt = { id: "a", name: "A창고", address: "가짜시 가짜로 1", isDefault: true, coord: { lat: 37.3, lng: 126.7 } };
const B: DepotAt = { id: "b", name: "B창고", address: "가짜시 가짜로 2", isDefault: false, coord: { lat: 37.6, lng: 127.0 } };
const coords: Record<string, { lat: number; lng: number }> = { s1: { lat: 37.31, lng: 126.71 }, s2: { lat: 37.32, lng: 126.72 }, s3: { lat: 37.59, lng: 126.99 } };
const leg = (min: number): Leg => ({ distanceM: min * 500, durationMin: min });
type Place = { id: string; name: string; address: string };
type Trip = { id: string; truckId: string; tripNo: number; stops: { stopId: string }[]; legs: Leg[]; depot?: Place; end?: Place; depotPick?: string };
const trip = (id: string, tripNo: number, stops: string[]): Trip => ({ id, truckId: "k", tripNo, stops: stops.map((stopId) => ({ stopId })), legs: [leg(11), ...stops.slice(1).map(() => leg(5)), leg(12)] });
const coordOf = (id: string) => coords[id];

describe("출발지 여러 곳", () => {
  it("운행 번호로 출발지 (안 고른 번째는 앞 번째)", () => {
    expect(depotIdFor(1, ["a", "b"], "x")).toBe("a");
    expect(depotIdFor(2, ["a", "b"], "x")).toBe("b");
    expect(depotIdFor(3, ["a", "b"], "x")).toBe("b");
    expect(depotIdFor(2, ["a", ""], "x")).toBe("a");
    expect(depotIdFor(1, [], "x")).toBe("x");
  });

  it("다 같은 창고면 받은 구간 그대로", () => {
    const out = applyDepots([trip("t1", 1, ["s1", "s2"]), trip("t2", 2, ["s3"])], { depots: [A, B], depotIds: ["a", "a"], coordOf });
    expect(out[0].legs[0].durationMin).toBe(11);
    expect(out[0].legs[2].durationMin).toBe(12);
    expect(out[0].depot?.name).toBe("A창고");
    expect(out[0].end?.name).toBe("A창고");
  });

  it("2번째 출발지가 B면: 1번째 운행은 마지막 곳 → B, 2번째 운행은 B → 첫 곳, 마지막은 복귀 장소(A)", () => {
    const out = applyDepots([trip("t1", 1, ["s1", "s2"]), trip("t2", 2, ["s3"])], { depots: [A, B], depotIds: ["a", "b"], coordOf });
    expect(out[0].end?.id).toBe("b");
    expect(out[0].legs[2].durationMin).not.toBe(12);
    expect(out[1].depot?.id).toBe("b");
    expect(out[1].legs[0].durationMin).toBeLessThan(5); // B 바로 옆
    expect(out[1].end?.id).toBe("a");
  });

  it("다시 A로 돌리면 받아 둔 구간으로 돌아온다", () => {
    const once = applyDepots([trip("t1", 1, ["s1", "s2"]), trip("t2", 2, ["s3"])], { depots: [A, B], depotIds: ["a", "b"], coordOf });
    const back = applyDepots(once, { depots: [A, B], depotIds: ["a", "a"], coordOf });
    expect(back[0].legs[2].durationMin).toBe(12);
    expect(back[1].legs[0].durationMin).toBe(11);
  });

  it("배차 결과에서 이 운행만 고른 출발지가 먼저", () => {
    const out = applyDepots([{ ...trip("t1", 1, ["s3"]), depotPick: "b" }], { depots: [A, B], depotIds: ["a"], coordOf });
    expect(out[0].depot?.id).toBe("b");
  });

  it("창고 목록이 비면 코드의 기본 창고", () => {
    const out = applyDepots([trip("t1", 1, ["s1"])], { depots: [], coordOf });
    expect(out[0].depot?.id).toBe("builtin");
    expect(out[0].legs[0].durationMin).toBe(11);
  });
});
