import { describe, expect, it } from "vitest";
import { planVehicles } from "../dispatch";
import { assignTripsUrgentIfShort } from "../fleet";
import { DEPOT } from "../regions";
import { estimateLeg, roadMinutes } from "../dispatch";
import { estimateSec, roadMFn, roadSecFn, travelSecFn } from "../travel";
import type { PlannedVehicle, Stop } from "../types";

// 가짜 좌표·가명만 쓴다.
const at = (dLat: number, dLng: number) => ({ lat: DEPOT.coord.lat + dLat, lng: DEPOT.coord.lng + dLng });
function stop(id: string, kg: number, coord: { lat: number; lng: number }): Stop {
  return {
    id, apartment: `A-${id}`, address: "", regionText: "", orders: [], weightKg: kg, unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30,
    coord, regionId: "anyang", regionFixed: false, weightFixed: false, geocoded: true, issues: [],
    sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
    sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
  };
}

describe("실제 이동 시간표", () => {
  it("표에 있으면 그 시간, 없으면 직선 어림, 같은 곳은 0", () => {
    const a = at(0.2, 0.2);
    const b = at(0.21, 0.2);
    const sec = travelSecFn({ sec: new Map([["a>b", 999]]), service: "" }, [{ id: "a", coord: a }, { id: "b", coord: b }]);
    expect(sec(a, b)).toBe(999);
    expect(sec(b, a)).toBe(999); // 반대 방향이 없으면 같은 값으로
    expect(sec(DEPOT.coord, a)).toBe(estimateSec(DEPOT.coord, a));
    expect(sec(a, a)).toBe(0);
  });

  it("직선으로 가까워도 실제로 오래 걸리면(산·강) 같은 노선에 묶지 않는다", () => {
    // A·B 는 직선으로 붙어 있고 C 는 조금 떨어져 있다. 2.5톤씩이라 한 노선에 두 곳만 실린다.
    const A = stop("A", 2500, at(0.2, 0.2));
    const B = stop("B", 2500, at(0.205, 0.2));
    const C = stop("C", 2500, at(0.2, 0.23));
    const D = stop("D", 2500, at(0.2, 0.235));
    const straight = planVehicles([A, B, C, D], { depot: DEPOT.coord });
    const pairsOf = (r: typeof straight) => r.vehicles.map((v) => v.stops.map((s) => s.stopId).sort().join("")).sort();
    expect(pairsOf(straight)).toEqual(["AB", "CD"]);
    // 실제로는 A↔B 사이에 산이 있어 1시간, A↔C·B↔D 는 큰길로 5분
    const table = new Map<string, number>([
      ["A>B", 3600], ["A>C", 300], ["B>D", 300], ["C>D", 3600], ["A>D", 3000], ["B>C", 3000],
    ]);
    const sec = travelSecFn({ sec: table, service: "" }, [A, B, C, D].map((s) => ({ id: s.id, coord: s.coord! })));
    const real = planVehicles([A, B, C, D], { depot: DEPOT.coord, dist: sec });
    expect(pairsOf(real)).toEqual(["AC", "BD"]);
  });
});

describe("도로 거리표", () => {
  const A = stop("A", 2500, at(0.2, 0.2));
  const B = stop("B", 2500, at(0.205, 0.2));
  const pts = [A, B].map((s) => ({ id: s.id, coord: s.coord! }));

  it("표에 있으면 도로 거리, 없으면 직선 × 1.35, 시간은 교통과 상관없이 거리로 어림", () => {
    const m = roadMFn({ sec: new Map(), m: new Map([["A>B", 4200]]), service: "" }, pts);
    expect(m(A.coord!, B.coord!)).toBe(4200);
    expect(m(B.coord!, A.coord!)).toBe(4200);
    expect(m(DEPOT.coord, A.coord!)).toBe(estimateLeg(DEPOT.coord, A.coord!).distanceM);
    expect(roadSecFn(m)(A.coord!, B.coord!)).toBeCloseTo(roadMinutes(4200) * 60);
  });

  it("근교 묶기는 도로 거리로 본다 (직선으로 가까워도 도로로 멀면 따로)", () => {
    const far = roadMFn({ sec: new Map(), m: new Map([["A>B", 40000]]), service: "" }, pts);
    const straight = planVehicles([A, B], { depot: DEPOT.coord, maxSpanKm: 15 });
    expect(straight.vehicles).toHaveLength(1);
    const road = planVehicles([A, B], { depot: DEPOT.coord, maxSpanKm: 15, dist: far, spanDist: far });
    expect(road.vehicles).toHaveLength(2);
  });
});

describe("긴급은 기사가 모자랄 때만", () => {
  const trip = (id: string, dur: number): PlannedVehicle => ({ id, regionId: "r", type: "", loadKg: 4000, stops: [{ stopId: id, pieceKg: 4000 }] });
  const drivers = [{ id: "1", name: "기사 1", capacityKg: 5000, regions: [] }];
  const durs: Record<string, number> = { 긴급: 60, 보통: 300 };
  const opts = { departMin: 480, durationOf: (t: PlannedVehicle) => durs[t.id], urgentCount: (t: PlannedVehicle) => (t.id === "긴급" ? 1 : 0) };

  it("다 보낼 수 있으면 긴급을 앞세우지 않는다 (오래 걸리는 노선부터)", () => {
    const r = assignTripsUrgentIfShort([trip("긴급", 60), trip("보통", 300)], drivers, { tripsPerTruck: 2, reloadMin: 30 }, opts);
    expect(r.unassigned).toHaveLength(0);
    expect(r.byTrip["보통"].tripNo).toBe(1);
  });

  it("못 보내는 노선이 생기면 긴급을 먼저 보낸다", () => {
    const r = assignTripsUrgentIfShort([trip("보통", 300), trip("긴급", 60)], drivers, { tripsPerTruck: 1, reloadMin: 30 }, opts);
    expect(Object.keys(r.byTrip)).toEqual(["긴급"]);
  });
});

import { fitDrivers } from "../fleet";
describe("기사 수를 추천 인원에 맞추기", () => {
  const d = (id: string, regions: string[], active = true) => ({ id, name: id, capacityKg: 5000, regions, active });
  const base = [d("평택", ["pyeongtaek", "siheung"]), d("서울", ["seoul-sw"]), d("인천", ["incheon-s"])];
  const on = (list: { id: string; active?: boolean }[]) => list.filter((x) => x.active).map((x) => x.id);

  it("남으면 오늘 권역과 덜 맞는 기사부터 끈다", () => {
    expect(on(fitDrivers(base, 2, ["siheung"]))).toEqual(["평택", "서울"]);
    expect(on(fitDrivers(base, 1, ["incheon-s"]))).toEqual(["인천"]);
  });
  it("모자라면 꺼진 기사(권역 맞는 순)를 켜고, 그래도 모자라면 새로 더한다", () => {
    const off = [d("평택", ["pyeongtaek"], false), d("서울", ["seoul-sw"], false)];
    expect(on(fitDrivers(off, 1, ["seoul-sw"]))).toEqual(["서울"]);
    const grown = fitDrivers(off, 4, []);
    expect(grown).toHaveLength(4);
    expect(grown.every((x) => x.active)).toBe(true);
  });
  it("기사 이름·톤수·방면은 그대로 두고 켜짐만 바꾼다", () => {
    const out = fitDrivers(base, 1, ["seoul-sw"]);
    expect(out.map((x) => [x.id, x.regions])).toEqual(base.map((x) => [x.id, x.regions]));
  });
});
