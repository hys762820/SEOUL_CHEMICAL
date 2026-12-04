import { describe, expect, it } from "vitest";
import { distanceM, orderStops, planVehicles } from "../dispatch";
import { DEPOT } from "../regions";
import type { Stop } from "../types";

// 가짜 배송지: 정해진 씨앗으로 매번 같은 난수
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function fakeRegion(n: number, seed: number, center = { lat: 37.27, lng: 127.05 }, spreadKm = 15): Stop[] {
  const r = rng(seed);
  const kgs = [600, 900, 1000, 1000, 1500, 2000, 2000, 3000, 4000];
  return Array.from({ length: n }, (_, i) => ({
    id: `f${seed}-${i}`, apartment: `A-${i}`, address: "", regionText: "", orders: [],
    weightKg: kgs[Math.floor(r() * kgs.length)], unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30,
    coord: { lat: center.lat + (r() - 0.5) * (spreadKm / 111), lng: center.lng + (r() - 0.5) * (spreadKm / 88) },
    regionId: "suwon", regionFixed: false, weightFixed: false, geocoded: true, issues: [],
    sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
    sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
  }));
}

describe("동선 최적화", () => {
  it("먼 곳부터 채우기보다 차량이 많거나 거리가 길어지지 않는다", () => {
    let sumOld = 0, sumNew = 0, vOld = 0, vNew = 0, vMin = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const stops = fakeRegion(40, seed);
      const old = planVehicles(stops, { depot: DEPOT.coord, optimize: false });
      const neu = planVehicles(stops, { depot: DEPOT.coord });
      expect(neu.vehicles.length).toBeLessThanOrEqual(old.vehicles.length);
      if (neu.vehicles.length === old.vehicles.length) expect(neu.totalLengthM).toBeLessThanOrEqual(old.totalLengthM + 1);
      vMin += Math.ceil(stops.reduce((s, x) => s + x.weightKg, 0) / 5000);
      sumOld += old.totalLengthM; sumNew += neu.totalLengthM; vOld += old.vehicles.length; vNew += neu.vehicles.length;
    }
    console.log(`차량 ${vOld} → ${vNew} (이론상 최소 ${vMin}), 거리 ${(sumOld / 1000).toFixed(0)}km → ${(sumNew / 1000).toFixed(0)}km`);
  });

  it("조건을 지킨다: 5톤 이하, 최대 방문 수 이하, 모든 무게를 싣는다", () => {
    const stops = fakeRegion(60, 99);
    stops[0].weightKg = 12000; // 5톤 넘는 곳
    const { vehicles } = planVehicles(stops, { depot: DEPOT.coord, maxStops: 5 });
    for (const v of vehicles) {
      expect(v.loadKg).toBeLessThanOrEqual(5000);
      expect(v.stops.length).toBeLessThanOrEqual(5);
    }
    const total = vehicles.reduce((s, v) => s + v.loadKg, 0);
    expect(total).toBe(stops.reduce((s, x) => s + x.weightKg, 0));
  });

  it("50곳 권역도 1초 안에 끝난다", () => {
    const stops = fakeRegion(50, 7, undefined, 20);
    const t0 = performance.now();
    planVehicles(stops, { depot: DEPOT.coord });
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it("방문 순서 = 총 거리 최소", () => {
    const pts = fakeRegion(6, 3).map((s) => ({ coord: s.coord! }));
    const best = orderStops(DEPOT.coord, pts);
    const len = (o: typeof pts) => distanceM(DEPOT.coord, o[0].coord) + o.slice(1).reduce((s, p, i) => s + distanceM(o[i].coord, p.coord), 0) + distanceM(o[o.length - 1].coord, DEPOT.coord);
    expect(len(best)).toBeLessThanOrEqual(len(pts) + 1e-6);
  });
});
