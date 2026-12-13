import { describe, expect, it } from "vitest";
import { cancelledDates, hasLive, liveStops, lockOfStop, refreshLocks, resolveLocks, type LockedTrip } from "../locks";
import { liveStopKeyOf } from "../driver-view";
import { matchLocks, routeKey, sendStateOf, type LinkLite } from "../send-progress";
import { findAffected } from "../outside";
import type { StoreSnapshot } from "../store";
import type { OrderRow, RoutedVehicle, Stop } from "../types";

// 관리자 모드 [빼기] → 대기 목록으로 돌아감. 가짜 견적·배송지·노선만 쓴다.
const order = (quoteNo: string, row: number): OrderRow => ({
  row, quoteNo, receivedAt: "2099-01-01", orderedAt: "", deliveryDate: "", timeText: "", item: "가짜", unitRaw: "20", unitKg: 20, bags: 10, apartment: "A-1",
  regionText: "", address: "가짜로 1", unloadMethod: "수작업", unloadPlace: "", specialNote: "", remark: "", ordered: false,
});
const stop = (id: string, quotes: string[]): Stop => ({
  id, apartment: id, address: "", regionText: "", orders: quotes.map((q, i) => order(q, i + 4)), weightKg: 1000,
  unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30, coord: { lat: 37.4, lng: 126.8 }, regionId: "r",
  regionFixed: false, weightFixed: false, geocoded: true, issues: [],
  sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
  sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
});
const A = stop("A-1", ["Q-1"]);
const B = stop("A-2", ["Q-2"]);
const C = stop("A-3", ["Q-3"]);
const DATE = "2099-12-14";

// 1번 기사 1번째 운행: A-1 → A-2 → A-3, 그중 A-2 를 뺌
const lock: LockedTrip = {
  truckId: "t1", driverName: "기사 1", capacityKg: 5000, tripNo: 1, regionId: "r",
  stops: [{ keys: ["Q-1"], pieceKg: 1000 }, { keys: ["Q-2"], pieceKg: 1000, cancelled: true }, { keys: ["Q-3"], pieceKg: 1000 }],
};
// 2번째 운행 (뒤 운행이 같이 깨지지 않는지)
const lock2: LockedTrip = { ...lock, tripNo: 2, stops: [{ keys: ["Q-9"], pieceKg: 1000 }] };
const D = stop("A-9", ["Q-9"]);
// 보낸 링크: 처음 보낸 그대로 (A-2 포함). 2번 곳(seq 2)을 뺌
const snapStops = [{ seq: 1, quoteNos: ["Q-1"] }, { seq: 2, quoteNos: ["Q-2"] }, { seq: 3, quoteNos: ["Q-3"] }];
const link: LinkLite = { token: "tok1", tripId: "기사 1 · 1노선", truckId: "t1", stopKey: liveStopKeyOf(snapStops, new Set([2])) };

describe("[빼기] 뒤 대기 목록으로", () => {
  it("뺀 곳이 배차 목록에 없어도 운행이 깨지지 않고, 뺀 곳만 빠진다 (뒤 운행도 그대로)", () => {
    const r = resolveLocks([lock, lock2], [A, C, D]); // A-2 는 대기 목록으로 감
    expect(r.dropped).toBe(0);
    expect(r.trips.map((t) => t.stops.map((x) => x.stopId))).toEqual([["A-1", "A-3"], ["A-9"]]);
    expect(r.trips[0].loadKg).toBe(2000);
  });

  it("뺀 곳을 같은 날 다시 넣어도 예전 운행이 차지하지 않는다", () => {
    expect(lockOfStop([lock], B)).toBeNull();
    expect(lockOfStop([lock], A)?.tripNo).toBe(1);
    const r = resolveLocks([lock], [A, B, C]);
    expect(r.trips[0].stops.map((x) => x.stopId)).toEqual(["A-1", "A-3"]);
  });

  it("다 뺀 운행은 빈 운행으로 만들지 않고, 깨진 것으로도 보지 않는다", () => {
    const empty: LockedTrip = { ...lock, stops: lock.stops.map((x) => ({ ...x, cancelled: true as const })) };
    const r = resolveLocks([empty, lock2], [D]);
    expect(r.dropped).toBe(0);
    expect(r.trips.map((t) => t.tripNo)).toEqual([2]);
  });

  it("관리자 모드 · 홈: 보낸 링크와 같은 노선으로 본다 (안 보냄 · 바뀜이 아님)", () => {
    const m = matchLocks([lock], [link]);
    expect(m.unsent).toEqual([]);
    expect(m.changed.size).toBe(0);
  });

  it("배차 결과: 뺀 곳을 뺀 노선이 '보냄'으로 보인다 (다시 보내라고 하지 않음)", () => {
    const r = resolveLocks([lock], [A, C]);
    const v = { ...r.trips[0], legs: [], path: [], source: "estimate" } as unknown as RoutedVehicle;
    const byId = { [A.id]: A, [C.id]: C };
    expect(routeKey(v, byId)).toBe(link.stopKey);
    expect(sendStateOf(v, [link], byId).state).toBe("sent");
  });

  it("손으로 고쳐도 뺀 곳 표시는 남는다 (대기 목록 '빠짐에서 돌아옴')", () => {
    const r = resolveLocks([lock], [A, C]);
    const next = refreshLocks([lock], r.trips, { [A.id]: A, [C.id]: C });
    expect(liveStops(next[0]).map((x) => x.keys[0])).toEqual(["Q-1", "Q-3"]);
    expect(cancelledDates({ [DATE]: next })).toEqual({ "Q-2": DATE });
  });

  it("모든 곳을 뺀 운행은 없는 운행으로 본다 (배차 결과 · 확정 목록에 안 남음)", () => {
    const empty: LockedTrip = { ...lock, tripNo: 1, stops: [{ keys: ["Q-2"], pieceKg: 1000, cancelled: true }] };
    expect(hasLive(empty)).toBe(false);
    expect(hasLive(lock)).toBe(true);
    // 배차 결과: 운행이 생기지 않는다
    expect(resolveLocks([empty], []).trips).toEqual([]);
    // 확정 목록: '안 보냄'으로 세지 않는다 (보낸 링크도 모든 곳을 빼 열쇠가 빈 값)
    const emptyLink: LinkLite = { ...link, stopKey: liveStopKeyOf([{ seq: 1, quoteNos: ["Q-2"] }], new Set([1])) };
    expect(emptyLink.stopKey).toBe("");
    expect(matchLocks([empty], [emptyLink])).toEqual({ unsent: [], changed: new Map() });
    expect(matchLocks([empty], []).unsent).toEqual([]);
    // 뺀 표시는 남아 대기 목록에 '빠짐에서 돌아옴'이 보인다
    expect(cancelledDates({ [DATE]: [empty] })).toEqual({ "Q-2": DATE });
  });

  it("배차 화면 자동 확인: 뺀 곳의 배송일이 지워진 것은 빨간 표시를 남기지 않는다", () => {
    const snap = (dates: Record<string, string>, locks: StoreSnapshot["locks"]): StoreSnapshot => ({ dates, windows: {}, contacts: {}, locks, drivers: [] });
    const before = snap({ "Q-1": DATE, "Q-2": DATE }, { [DATE]: [{ ...lock, stops: lock.stops.map((x) => ({ keys: x.keys, pieceKg: x.pieceKg })) }] });
    const after = snap({ "Q-1": DATE }, { [DATE]: [lock] });
    const rows = findAffected({
      change: { dates: ["Q-2"], windows: [], contacts: [] },
      before,
      after,
      stops: [A, B, C],
      routed: [{ id: "T1", truckId: "t1", driverName: "기사 1", tripNo: 1, stops: [{ stopId: "A-1" }, { stopId: "A-2" }, { stopId: "A-3" }] } as unknown as RoutedVehicle],
      routeDate: DATE,
      locks: before.locks,
    });
    expect(rows).toEqual([]);
  });
});
