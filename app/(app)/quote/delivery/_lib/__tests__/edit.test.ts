import { describe, expect, it } from "vitest";
import { planVehicles } from "../dispatch";
import { addToTrip, bestInsertIndex, moveInTrip, moveToTrip, reassignTrip } from "../edit";
import { assignTrips } from "../fleet";
import { spanM } from "../geo";
import type { LatLng, PlannedVehicle, Stop } from "../types";

// 가짜 좌표·배송지만 쓴다.
const depot: LatLng = { lat: 37.34, lng: 126.73 };
const at = (km: number): LatLng => ({ lat: 37.5, lng: 127.0 + km / 88.2 }); // 위도 37.5에서 경도 1도 ≈ 88km
const stop = (id: string, kg: number, coord: LatLng): Stop => ({
  id, apartment: id, address: "", regionText: "", orders: [], weightKg: kg,
  unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30, coord, regionId: "r",
  regionFixed: false, weightFixed: false, geocoded: true, issues: [],
  sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
    sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
});
const trip = (id: string, stopIds: string[], kg = 1000, capacityKg = 5000): PlannedVehicle => ({
  id, regionId: "r", type: "", capacityKg, loadKg: kg * stopIds.length, stops: stopIds.map((stopId) => ({ stopId, pieceKg: kg })),
});

describe("근교 묶기 (한 노선 안 아파트끼리 최대 거리)", () => {
  // 같은 권역, 무게로는 한 차에 다 들어가지만 0km·2km 와 40km·42km 로 멀리 떨어진 두 무리
  const stops = [stop("a", 1000, at(0)), stop("b", 1000, at(2)), stop("c", 1000, at(40)), stop("d", 1000, at(42))];

  it("제한이 없으면 한 차로 묶는다", () => {
    expect(planVehicles(stops, { depot, maxStops: 6 }).vehicles).toHaveLength(1);
  });

  it("15km 로 제한하면 먼 무리끼리는 따로 묶는다", () => {
    const v = planVehicles(stops, { depot, maxStops: 6, maxSpanKm: 15 }).vehicles;
    expect(v).toHaveLength(2);
    const byId = Object.fromEntries(stops.map((s) => [s.id, s.coord!]));
    for (const x of v) expect(spanM(x.stops.map((s) => byId[s.stopId]))).toBeLessThanOrEqual(15_000);
  });
});

describe("노선이 남지 않게 (추가 기사)", () => {
  it("기사가 모자라면 grow 로 추가 기사를 넣어 모두 배정한다", () => {
    const trips = ["t1", "t2", "t3"].map((id) => trip(id, [id], 4000));
    const opts = { departMin: 480, durationOf: () => 300, urgentCount: () => 0 };
    const rules = { tripsPerTruck: 1, reloadMin: 30 };
    const one = [{ id: "d1", name: "기사 1", capacityKg: 5000, regions: [] }];
    expect(assignTrips(trips, one, rules, opts).unassigned).toHaveLength(2);
    const grown = assignTrips(trips, one, rules, { ...opts, grow: { capacityKg: 5000 } });
    expect(grown.unassigned).toHaveLength(0);
    expect(grown.trucks.filter((k) => k.id.startsWith("추가-"))).toHaveLength(2);
  });
});

describe("손으로 고치기", () => {
  const coords: Record<string, LatLng> = { a: at(0), b: at(5), c: at(10), x: at(6) };
  const coordOf = (id: string) => coords[id];

  it("순서를 한 칸 바꾸고, 끝에서는 그대로", () => {
    const trips = [trip("T1", ["a", "b", "c"])];
    expect(moveInTrip(trips, "T1", 1, -1).trips[0].stops.map((s) => s.stopId)).toEqual(["b", "a", "c"]);
    expect(moveInTrip(trips, "T1", 0, -1).changed).toEqual([]);
    expect(moveInTrip(trips, "T1", 2, 1).changed).toEqual([]);
  });

  it("다른 노선으로 옮기면 거리가 덜 늘어나는 자리에 넣고 무게를 다시 센다", () => {
    const trips = [trip("T1", ["a", "c"]), trip("T2", ["x"])];
    const r = moveToTrip(trips, "T2", 0, "T1", coordOf, depot);
    const t1 = r.trips.find((t) => t.id === "T1")!;
    expect(t1.stops.map((s) => s.stopId)).toEqual(["a", "x", "c"]);
    expect(t1.loadKg).toBe(3000);
    expect(r.removed).toEqual(["T2"]); // 마지막 곳을 옮겨 빈 노선은 없앤다
    expect(r.trips.map((t) => t.id)).toEqual(["T1"]);
    expect(r.overKg).toBe(0);
  });

  it("차 톤수를 넘으면 넘는 양을 알려 준다", () => {
    const trips = [trip("T1", ["a", "b"], 2000, 4500), trip("T2", ["c", "x"], 1000)];
    expect(moveToTrip(trips, "T2", 0, "T1", coordOf, depot).overKg).toBe(500);
  });

  it("넣을 자리: 창고 → … → 창고 직선 거리가 가장 덜 늘어나는 곳", () => {
    expect(bestInsertIndex(depot, [at(0), at(10)], at(5))).toBe(1);
  });

  it("기사를 바꾸면 그 기사의 다음 노선 번호가 되고, 톤수를 넘으면 알려 준다", () => {
    const trips = [
      { ...trip("기사 1 · 1노선", ["a"], 4800), truckId: "d1", tripNo: 1 },
      { ...trip("기사 2 · 1노선", ["b"], 1000), truckId: "d2", tripNo: 1 },
    ];
    const r = reassignTrip(trips, "기사 1 · 1노선", { id: "d2", name: "기사 2", capacityKg: 4500 });
    const moved = r.trips[0];
    expect(moved).toMatchObject({ id: "기사 2 · 2노선", truckId: "d2", tripNo: 2, capacityKg: 4500, edited: true });
    expect(r.overKg).toBe(300);
    expect(reassignTrip(trips, "기사 2 · 1노선", { id: "d2", name: "기사 2", capacityKg: 5000 }).trips).toBe(trips);
  });

  it("대기 목록 아파트를 가까운 자리에 넣고, 이미 있으면 그대로", () => {
    const trips = [trip("T1", ["a", "c"])];
    const r = addToTrip(trips, "T1", { stopId: "x", pieceKg: 500 }, coordOf, depot);
    expect(r.trips[0].stops.map((s) => s.stopId)).toEqual(["a", "x", "c"]);
    expect(r.trips[0].loadKg).toBe(2500);
    expect(addToTrip(trips, "T1", { stopId: "a", pieceKg: 500 }, coordOf, depot).changed).toEqual([]);
  });
});
