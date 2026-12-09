import { describe, expect, it } from "vitest";
import { assignTrips } from "../fleet";
import { isLocked, lockOfStop, lockTrip, refreshLocks, remainingStops, resolveLocks, unlockTrip } from "../locks";
import type { OrderRow, PlannedVehicle, Stop } from "../types";

// 가짜 견적·배송지·노선만 쓴다.
const order = (quoteNo: string, row: number, bags = 10): OrderRow => ({
  row, quoteNo, receivedAt: "2026-11-10", orderedAt: "", deliveryDate: "", timeText: "", item: "가짜", unitRaw: "20", unitKg: 20, bags, apartment: "A-1",
  regionText: "", address: "가짜로 1", unloadMethod: "수작업", unloadPlace: "", specialNote: "", remark: "", ordered: false,
});
const stop = (id: string, quotes: string[], weightKg = 1000): Stop => ({
  id, apartment: id, address: "", regionText: "", orders: quotes.map((q, i) => order(q, i + 4)), weightKg,
  unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30, coord: { lat: 37.4, lng: 126.8 }, regionId: "r",
  regionFixed: false, weightFixed: false, geocoded: true, issues: [],
  sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
    sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
});
const routed = (truckId: string, tripNo: number, stopIds: string[], kg = 1000) => ({
  id: `기사 ${truckId} · ${tripNo}노선`, regionId: "r", type: "5톤", truckId, driverName: `기사 ${truckId}`, capacityKg: 5000, tripNo,
  loadKg: kg * stopIds.length, stops: stopIds.map((stopId) => ({ stopId, pieceKg: kg })),
});

const A = stop("A-1", ["Q-1"]);
const B = stop("A-2", ["Q-2", "Q-3"]);
const C = stop("A-3", ["Q-4"]);
const byId = { [A.id]: A, [B.id]: B, [C.id]: C };
const all = [routed("1", 1, ["A-1"]), routed("1", 2, ["A-2"]), routed("2", 1, ["A-3"])];

describe("확정 노선 고정", () => {
  it("2노선을 확정하면 같은 기사의 1노선도 확정, 다른 기사는 그대로", () => {
    const l = lockTrip([], all, all[1], byId);
    expect(l.map((x) => `${x.truckId}.${x.tripNo}`)).toEqual(["1.1", "1.2"]);
    expect(isLocked(l, "2", 1)).toBe(false);
  });

  it("확정을 풀면 그 노선과 뒤 노선이 같이 풀린다", () => {
    const l = lockTrip([], all, all[1], byId);
    expect(unlockTrip(l, "1", 1)).toEqual([]);
    expect(unlockTrip(l, "1", 2).map((x) => x.tripNo)).toEqual([1]);
  });

  it("견적번호로 저장해서 엑셀을 다시 올려도(배송지 id가 바뀌어도) 찾는다", () => {
    const l = lockTrip([], all, all[0], byId);
    const again = stop("s-99-1", ["Q-1"]);
    const r = resolveLocks(l, [again, B, C]);
    expect(r.trips[0].stops[0].stopId).toBe("s-99-1");
    expect(r.dropped).toBe(0);
    expect(lockOfStop(l, again)?.tripNo).toBe(1);
    expect(lockOfStop(l, C)).toBeNull();
  });

  it("확정 노선의 배송지가 목록에서 빠지면 그 노선과 뒤 노선은 쓰지 않는다", () => {
    const l = lockTrip([], all, all[1], byId);
    const r = resolveLocks(l, [B, C]); // A-1(1노선) 빠짐
    expect(r.trips).toHaveLength(0);
    expect(r.dropped).toBe(2);
    expect(r.kept).toEqual([]);
  });

  it("확정 노선에 실린 만큼 빼고 나머지만 다시 배차한다 (나뉜 배송지는 남은 무게로)", () => {
    const big = stop("BIG", ["Q-9"], 7000);
    const left = remainingStops([A, big, C], [{ stops: [{ stopId: "A-1", pieceKg: 1000 }, { stopId: "BIG", pieceKg: 5000 }] }]);
    expect(left.map((s) => [s.id, s.weightKg])).toEqual([["BIG", 2000], ["A-3", 1000]]);
  });

  it("확정 노선이 있는 기사는 그 다음 번호부터, 복귀 뒤에 새 노선을 받는다", () => {
    const t: PlannedVehicle = { id: "new", regionId: "r", type: "", loadKg: 3000, stops: [{ stopId: "x", pieceKg: 3000 }] };
    const r = assignTrips([t], [{ id: "1", name: "기사 1", capacityKg: 5000, regions: [] }], { tripsPerTruck: 3, reloadMin: 30 }, {
      departMin: 480, durationOf: () => 120, urgentCount: () => 0, taken: { "1": { trips: 2, endMin: 780 } },
    });
    expect(r.byTrip.new.tripNo).toBe(3);
    expect(r.trucks[0].endMin).toBe(780 + 30 + 120);
  });

  it("확정 노선으로 하루 노선 수가 찼으면 그 기사에게 더 주지 않는다", () => {
    const t: PlannedVehicle = { id: "new", regionId: "r", type: "", loadKg: 3000, stops: [{ stopId: "x", pieceKg: 3000 }] };
    const r = assignTrips([t], [{ id: "1", name: "기사 1", capacityKg: 5000, regions: [] }], { tripsPerTruck: 2, reloadMin: 30 }, {
      departMin: 480, durationOf: () => 120, urgentCount: () => 0, taken: { "1": { trips: 2, endMin: 780 } },
    });
    expect(r.unassigned.map((u) => u.tripId)).toEqual(["new"]);
  });
});

describe("[이대로 확정] 이유", () => {
  it("약속을 못 지키는 곳의 이유를 확정 노선에 남기고, 손으로 고쳐도 같은 곳이면 유지", () => {
    const l = lockTrip([], all, all[1], byId, { "A-2": "아파트에 늦는다고 알림" });
    expect(l.find((x) => x.tripNo === 2)!.stops[0].lateOk).toBe("아파트에 늦는다고 알림");
    expect(l.find((x) => x.tripNo === 1)!.stops[0].lateOk).toBeUndefined();
    const r = refreshLocks(l, all, byId);
    expect(r.find((x) => x.tripNo === 2)!.stops[0].lateOk).toBe("아파트에 늦는다고 알림");
  });
});

describe("확정 운행의 손으로 고른 출발 창고", () => {
  it("확정할 때 남기고, 다시 읽으면 운행에 붙는다", () => {
    const picked = all.map((v, i) => (i === 0 ? { ...v, depotPick: "depot-b" } : v));
    const l = lockTrip([], picked, picked[1], byId);
    expect(l.find((x) => x.tripNo === 1)?.depotPick).toBe("depot-b");
    expect(l.find((x) => x.tripNo === 2)?.depotPick).toBeUndefined();
    const r = resolveLocks(l, [A, B, C]);
    expect(r.trips.find((t) => t.tripNo === 1)?.depotPick).toBe("depot-b");
  });
});
