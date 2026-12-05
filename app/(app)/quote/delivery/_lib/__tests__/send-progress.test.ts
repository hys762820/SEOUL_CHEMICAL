import { describe, expect, it } from "vitest";
import { matchLocks, progressOf, routeKey, sendStateOf, unsentLocks, type LinkLite } from "../send-progress";
import type { LockedTrip } from "../locks";
import type { OrderRow, RoutedVehicle, Stop } from "../types";

// 가짜 견적·배송지·노선만 쓴다.
const order = (quoteNo: string, row: number): OrderRow => ({
  row, quoteNo, receivedAt: "2026-11-10", orderedAt: "", deliveryDate: "", timeText: "", item: "가짜", unitRaw: "20", unitKg: 20, bags: 10, apartment: "A-1",
  regionText: "", address: "가짜로 1", unloadMethod: "수작업", unloadPlace: "", specialNote: "", remark: "", ordered: false,
});
const stop = (id: string, quotes: string[]): Stop => ({
  id, apartment: id, address: "", regionText: "", orders: quotes.map((q, i) => order(q, i + 4)), weightKg: 1000,
  unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30, coord: { lat: 37.4, lng: 126.8 }, regionId: "r",
  regionFixed: false, weightFixed: false, geocoded: true, issues: [],
  sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
  sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
});
const trip = (truckId: string, tripNo: number, stopIds: string[], locked = false): RoutedVehicle => ({
  id: `기사 ${truckId} · ${tripNo}노선`, regionId: "r", type: "5톤", truckId, driverName: `기사 ${truckId}`, capacityKg: 5000, tripNo,
  loadKg: 1000 * stopIds.length, stops: stopIds.map((stopId) => ({ stopId, pieceKg: 1000 })), legs: [], path: [], source: "estimate", locked,
});

const A = stop("A-1", ["Q-1"]);
const B = stop("A-2", ["Q-2", "Q-3"]);
const C = stop("A-3", ["Q-4"]);
const byId = { [A.id]: A, [B.id]: B, [C.id]: C };
const link = (v: RoutedVehicle, key = routeKey(v, byId)): LinkLite => ({ token: `t-${v.id}`, tripId: v.id, truckId: v.truckId ?? null, stopKey: key });

describe("진행 줄", () => {
  const t1 = trip("1", 1, ["A-1", "A-2"], true);
  const t2 = trip("2", 1, ["A-3"]);

  it("링크가 없으면 안 보냄, 같은 노선이면 보냄, 순서가 바뀌면 바뀜", () => {
    expect(sendStateOf(t1, [], byId).state).toBe("none");
    expect(sendStateOf(t1, [link(t1)], byId).state).toBe("sent");
    expect(sendStateOf(t1, [link(t1, "Q-2+Q-3/Q-1")], byId).state).toBe("changed");
  });

  it("다시 배차해 노선 이름이 바뀌어도 같은 기사·같은 배송지면 보낸 것으로 본다", () => {
    const renamed = { ...t1, id: "lock:1:1" };
    expect(sendStateOf(renamed, [link(t1)], byId).state).toBe("sent");
  });

  it("확정·보냄·바뀜 수를 센다", () => {
    expect(progressOf([t1, t2], [link(t1)], byId)).toEqual({ total: 2, locked: 1, sent: 1, changed: 0 });
  });

  it("관리자 모드: 확정했지만 링크가 없는 노선만 남긴다", () => {
    const lock = (truckId: string, keys: string[][]): LockedTrip => ({
      truckId, driverName: `기사 ${truckId}`, capacityKg: 5000, tripNo: 1, regionId: "r", stops: keys.map((k) => ({ keys: k, pieceKg: 1000 })),
    });
    const l1 = lock("1", [["Q-1"], ["Q-2", "Q-3"]]);
    const l2 = lock("2", [["Q-4"]]);
    expect(unsentLocks([l1, l2], [link(t1)])).toEqual([l2]);
  });
});

describe("관리자 모드: 보낸 뒤 바뀐 노선", () => {
  const lock = (truckId: string, keys: string[][]): LockedTrip => ({
    truckId, driverName: `기사 ${truckId}`, capacityKg: 5000, tripNo: 1, regionId: "r", stops: keys.map((k) => ({ keys: k, pieceKg: 1000 })),
  });
  const sent: LinkLite = { token: "t1", tripId: "기사 1 · 1노선", truckId: "1", stopKey: "Q-1/Q-2+Q-3" };

  it("같은 기사·겹치는 견적이 있는데 노선이 다르면 '바뀜', 안 보낸 노선으로 세지 않는다", () => {
    const now = lock("1", [["Q-2", "Q-3"]]); // Q-1 이 빠짐
    const m = matchLocks([now], [sent]);
    expect(m.unsent).toEqual([]);
    expect(m.changed.get("t1")).toBe(now);
  });

  it("겹치는 견적이 없으면 안 보낸 노선", () => {
    const other = lock("1", [["Q-9"]]);
    expect(matchLocks([other], [sent]).unsent).toEqual([other]);
  });
});
