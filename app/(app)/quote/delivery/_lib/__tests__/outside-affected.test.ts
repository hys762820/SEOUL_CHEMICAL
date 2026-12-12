import { describe, expect, it } from "vitest";
import { findAffected, md } from "../outside";
import type { StoreSnapshot } from "../store";
import type { OrderRow, RoutedVehicle, Stop } from "../types";

// 가짜 견적·배송지·노선만 쓴다.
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
const trip = (id: string, tripNo: number, stopIds: string[]) =>
  ({ id, regionId: "r", type: "5톤", truckId: "t1", driverName: "기사 1", capacityKg: 5000, tripNo, loadKg: 0, stops: stopIds.map((stopId) => ({ stopId, pieceKg: 1000 })), legs: [], path: [], source: "estimate" }) as unknown as RoutedVehicle;
const snap = (dates: Record<string, string>): StoreSnapshot => ({ dates, windows: {}, contacts: {}, locks: {}, drivers: [] });

const A = stop("A-1", ["Q-1"]);
const B = stop("A-2", ["Q-2"]);
const C = stop("A-3", ["Q-3"]);

describe("이미 배차된 건 찾기", () => {
  it("배차 결과에 있는 곳의 날짜가 바뀌면 빼야 하는 건, 배차 안 된 곳은 빼고 본다", () => {
    const r = findAffected({
      change: { dates: ["Q-1", "Q-3"], windows: [], contacts: [] },
      before: snap({ "Q-1": "2099-12-05", "Q-3": "2099-12-05" }),
      after: snap({ "Q-1": "2099-12-06", "Q-3": "2099-12-06" }),
      stops: [A, B, C],
      routed: [trip("T1", 1, ["A-2", "A-1"])],
      routeDate: "2099-12-05",
      locks: {},
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ quoteNo: "Q-1", apt: "A-1", dateMoved: true, what: "날짜 2099-12-05 → 2099-12-06", inRoute: { tripId: "T1", label: "기사 1 1번째 운행의 2번째 곳" } });
  });

  it("희망 시간·담당자만 바뀌면 알리기만 한다", () => {
    const r = findAffected({
      change: { dates: [], windows: ["Q-1"], contacts: ["Q-1"] },
      before: snap({}),
      after: snap({}),
      stops: [A],
      routed: [trip("T1", 1, ["A-1"])],
      routeDate: "2099-12-05",
      locks: {},
    });
    expect(r[0]).toMatchObject({ dateMoved: false, what: "희망 시간 바뀜 · 담당자 바뀜" });
  });

  it("확정 노선(다른 날짜)에 있는 곳도 잡는다. 날짜가 그 날로 되돌아오면 알리지 않는다", () => {
    const locks = { "2099-12-07": [{ truckId: "t1", driverName: "기사 1", capacityKg: 5000, tripNo: 2, regionId: "r", stops: [{ keys: ["Q-2"], pieceKg: 1000 }] }] };
    const moved = findAffected({ change: { dates: ["Q-2"], windows: [], contacts: [] }, before: snap({ "Q-2": "2099-12-07" }), after: snap({}), stops: [B], routed: null, routeDate: "2099-12-05", locks });
    expect(moved[0]).toMatchObject({ dateMoved: true, what: "날짜 2099-12-07 → 없음", inLock: { date: "2099-12-07", tripNo: 2, label: "2099-12-07 기사 1 2번째 운행 (확정)" } });
    const same = findAffected({ change: { dates: ["Q-2"], windows: [], contacts: [] }, before: snap({}), after: snap({ "Q-2": "2099-12-07" }), stops: [B], routed: null, routeDate: "2099-12-05", locks });
    expect(same).toEqual([]);
  });

  it("날짜 글자", () => {
    expect(md("2099-01-09")).toBe("2099-01-09");
    expect(md(null)).toBe("없음");
  });
});
