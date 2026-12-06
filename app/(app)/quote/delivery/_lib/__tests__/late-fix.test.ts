import { describe, expect, it } from "vitest";
import { lateFixes } from "../late-fix";
import type { Leg, PlannedVehicle, Stop } from "../types";

// 가짜 배송지 (가명). 구간마다 30분, 하차 30분
const stop = (id: string, w: { from?: number; to?: number } | null): Stop =>
  ({ id, apartment: id, unloadMin: 30, timeWindow: w, coord: { lat: 37.4, lng: 126.9 } }) as unknown as Stop;
const legs = (n: number): Leg[] => Array.from({ length: n + 1 }, () => ({ distanceM: 0, durationMin: 30 }));
const trip = (ids: string[], locked = false): PlannedVehicle & { legs: Leg[]; locked?: boolean } => ({
  id: "t",
  regionId: "r",
  type: "",
  loadKg: 1,
  stops: ids.map((stopId) => ({ stopId, pieceKg: 1 })),
  legs: legs(ids.length),
  locked,
});
const legMin = () => 30;

describe("lateFixes", () => {
  it("다 맞으면 없음", () => {
    const byId = { a: stop("a", null), b: stop("b", null) };
    expect(lateFixes([trip(["a", "b"])], { byId, startOf: () => 480, legMin })).toEqual([]);
  });

  it("순서만 바꾸면 맞으면 reorder", () => {
    // 8:00 출발: a 8:30 도착, b 9:30 도착. b 를 9:00까지 원하면 b 를 먼저 가면 맞음
    const byId = { a: stop("a", null), b: stop("b", { to: 540 }) };
    const r = lateFixes([trip(["a", "b"])], { byId, startOf: () => 480, legMin });
    expect(r).toEqual([{ vid: "t", kind: "reorder", late: [{ stopId: "b", arrive: 570 }] }]);
  });

  it("순서로도 안 되면 replan", () => {
    const byId = { a: stop("a", null), b: stop("b", { to: 490 }) };
    expect(lateFixes([trip(["a", "b"])], { byId, startOf: () => 480, legMin })[0].kind).toBe("replan");
  });

  it("확정 노선은 locked", () => {
    const byId = { a: stop("a", null), b: stop("b", { to: 540 }) };
    expect(lateFixes([trip(["a", "b"], true)], { byId, startOf: () => 480, legMin })[0].kind).toBe("locked");
  });
});
