import { describe, expect, it } from "vitest";
import { fromMinutes, orderStops, planVehicles, timeline, vehicleTypeFor } from "../dispatch";
import { DEPOT } from "../regions";
import type { Stop } from "../types";

// 가명·가짜 좌표만 쓴다.
function stop(id: string, kg: number, lat: number, lng: number, regionId = "seoul-sw"): Stop {
  return {
    id, apartment: `A-${id}`, address: `가짜로 ${id}`, regionText: "", orders: [], weightKg: kg,
    unloadMethod: "수작업", unloadPlace: "지상", notes: [], unloadMin: 30,
    coord: { lat, lng }, regionId, regionFixed: false, weightFixed: false, geocoded: true, issues: [],
    sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
    sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
  };
}

describe("차량 종류", () => {
  it("4.5톤 넘으면 5톤, 아니면 4.5톤", () => {
    expect(vehicleTypeFor(4500)).toBe("4.5톤");
    expect(vehicleTypeFor(4501)).toBe("5톤");
    expect(vehicleTypeFor(1200)).toBe("4.5톤");
  });
});

describe("배차", () => {
  it("한 대에 5톤을 넘지 않고 최대 방문 수를 지킨다", () => {
    const stops = Array.from({ length: 20 }, (_, i) => stop(`${i}`, 900, 37.5 + i * 0.003, 126.88 + i * 0.002));
    const { vehicles } = planVehicles(stops, { depot: DEPOT.coord, maxStops: 6 });
    for (const v of vehicles) {
      expect(v.loadKg).toBeLessThanOrEqual(5000);
      expect(v.stops.length).toBeLessThanOrEqual(6);
    }
    const total = vehicles.reduce((s, v) => s + v.loadKg, 0);
    expect(total).toBe(20 * 900);
  });

  // 위도 1도 ≈ 111.2km (직선). 근교 묶기 15km
  const KM = 1 / 111.195;
  it("한 곳이 5톤을 조금(10% 안) 넘으면 나누지 않고 한 대, 많이 넘으면 5톤씩 나눈다", () => {
    const one = planVehicles([stop("a", 5100, 36.1, 128.4)], { depot: DEPOT.coord });
    expect(one.vehicles.map((v) => v.loadKg)).toEqual([5100]);
    const two = planVehicles([stop("a", 5600, 36.1, 128.4)], { depot: DEPOT.coord });
    expect(two.vehicles.map((v) => v.loadKg).sort((x, y) => y - x)).toEqual([5000, 600]);
  });

  it("권역이 달라도 14km 안이면 한 차에 싣는다", () => {
    const stops = [stop("a", 1000, 37.5, 126.9, "seoul-sw"), stop("b", 1000, 37.5 + 14 * KM, 126.9, "incheon-s")];
    const { vehicles } = planVehicles(stops, { depot: DEPOT.coord, maxSpanKm: 15 });
    expect(vehicles).toHaveLength(1);
  });

  it("16km 떨어지면 따로 싣는다", () => {
    const stops = [stop("a", 1000, 37.5, 126.9), stop("b", 1000, 37.5 + 16 * KM, 126.9)];
    const { vehicles } = planVehicles(stops, { depot: DEPOT.coord, maxSpanKm: 15 });
    expect(vehicles).toHaveLength(2);
  });

  it("가까워도 합계가 차 톤수(5톤)를 넘으면 2대", () => {
    const stops = [stop("a", 3000, 37.5, 126.9), stop("b", 3000, 37.501, 126.9)];
    const { vehicles } = planVehicles(stops, { depot: DEPOT.coord, maxSpanKm: 15 });
    expect(vehicles).toHaveLength(2);
  });

  it("지하는 가까워도 혼자 한 차 (독차)", () => {
    const under = { ...stop("u", 1000, 37.5, 126.9), unloadPlace: "지하 1곳" };
    const { vehicles } = planVehicles([under, stop("b", 1000, 37.501, 126.9)], { depot: DEPOT.coord, maxSpanKm: 15 });
    expect(vehicles).toHaveLength(2);
    expect(vehicles.find((v) => v.stops[0].stopId === "u")).toMatchObject({ solo: "지하", stops: [{ stopId: "u" }] });
  });

  it("메모에 '독차'가 있어도 혼자 한 차", () => {
    const s = { ...stop("m", 1000, 37.5, 126.9), notes: ["독차 요청"] };
    const { vehicles } = planVehicles([s, stop("b", 1000, 37.501, 126.9)], { depot: DEPOT.coord, maxSpanKm: 15 });
    expect(vehicles.find((v) => v.stops[0].stopId === "m")?.solo).toBe("독차");
  });

  it("7톤인 곳을 4.5톤 차로 보내면 4.5톤 + 2.5톤으로 나눈다", () => {
    const { vehicles } = planVehicles([stop("big", 7000, 37.5, 126.9)], { depot: DEPOT.coord, maxKg: 4500 });
    expect(vehicles.map((v) => v.loadKg).sort((a, b) => b - a)).toEqual([4500, 2500]);
  });

  it("권역을 모르는 곳도 좌표만 있으면 묶는다", () => {
    const s = stop("n", 1000, 37.5, 126.9);
    s.regionId = null;
    const { vehicles, skipped } = planVehicles([s, stop("b", 1000, 37.501, 126.9)], { depot: DEPOT.coord, maxSpanKm: 15 });
    expect(skipped).toEqual([]);
    expect(vehicles).toHaveLength(1);
  });

  it("5톤 넘는 아파트는 5톤씩 나누고 남은 양은 묶는다", () => {
    const stops = [stop("big", 12000, 37.5, 126.9), stop("small", 1500, 37.501, 126.901)];
    const { vehicles } = planVehicles(stops, { depot: DEPOT.coord });
    const full = vehicles.filter((v) => v.loadKg === 5000 && v.stops.length === 1);
    expect(full).toHaveLength(2);
    const mixed = vehicles.find((v) => v.stops.length === 2)!;
    expect(mixed.loadKg).toBe(3500);
    expect(mixed.type).toBe("4.5톤");
  });

  it("좌표가 없으면 배차하지 않고 알려 준다", () => {
    const s = stop("x", 1000, 37.5, 126.9);
    s.coord = null;
    const { vehicles, skipped } = planVehicles([s], { depot: DEPOT.coord });
    expect(vehicles).toHaveLength(0);
    expect(skipped).toEqual(["x"]);
  });

  it("방문 순서는 왔다 갔다 하지 않는다", () => {
    // 창고를 꼭짓점으로 한 사각형의 나머지 세 꼭짓점: 둘레를 따라 한 바퀴 돌아야 가장 짧다.
    const depot = { lat: 37.0, lng: 127.0 };
    const pts = [
      { id: "B", coord: { lat: 37.01, lng: 127.01 } },
      { id: "A", coord: { lat: 37.01, lng: 127.0 } },
      { id: "C", coord: { lat: 37.0, lng: 127.01 } },
    ];
    const ordered = orderStops(depot, pts).map((x) => x.id).join("");
    expect(["ABC", "CBA"]).toContain(ordered);
  });
});

describe("시간", () => {
  it("출발 + 이동 + 하차로 도착과 복귀를 계산한다", () => {
    const t = timeline(8 * 60, [
      { distanceM: 10000, durationMin: 20 },
      { distanceM: 5000, durationMin: 10 },
      { distanceM: 15000, durationMin: 25 },
    ], [30, 40]);
    expect(t.arrive.map(fromMinutes)).toEqual(["08:20", "09:00"]);
    expect(fromMinutes(t.back)).toBe("10:05");
    expect(t.totalDistanceM).toBe(30000);
  });
});
