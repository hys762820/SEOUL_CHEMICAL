// 배차 계획: 발송 목록에서 고른 곳으로 권역별 합계, 추천(기사 몇 명·한 노선 몇 곳·하루 몇 노선),
// 오늘 나오는 기사로 돌려 본 결과를 만든다.
// 이동 시간은 카카오로 미리 받은 실제 이동 시간표(travelSec)를 쓰고, 없으면 직선 거리 × 1.5배로 어림한다.
// [이 계획으로 배차]를 누르면 같은 노선으로 실제 길(교통 반영)을 받아 다시 배정한다.

import { DEPOT, REGIONS } from "./regions";
import { estimateLeg, orderForWindows, planVehicles, timeline, TRUCK_MAX_KG, type Timeline } from "./dispatch";
import { assignTripsUrgentIfShort, chooseRegionPlans, type Assignment, type Driver, type FleetRules } from "./fleet";
import type { LatLng, Leg, PlannedVehicle, Stop } from "./types";

/** 계획 단계 주행 시간 여유 배수 */
export const DRIVE_MARGIN = 1.5;

export type PlanInput = {
  stops: Stop[];
  drivers: Driver[];
  rules: FleetRules;
  maxStops: number;
  departMin: number;
  isUrgent: (stopId: string) => boolean;
  /** 두 좌표 사이 실제 이동 시간(초). 없으면 직선 거리로 어림 */
  travelSec?: (a: LatLng, b: LatLng) => number;
};

export type RegionRow = {
  regionId: string;
  name: string;
  color: string;
  count: number;
  kg: number;
  urgent: number;
  trips: number;
  stopsPerTrip: number;
  /** 노선 하나 평균 시간(분, 하차 포함 어림) */
  avgTripMin: number;
  /** 이 권역 노선만 따로 돌면 기사 1명이 하루에 몇 노선 가능한지 (마감 기준 어림) */
  tripsPerDay: number;
};

export type Plan = {
  rows: RegionRow[];
  totalKg: number;
  /** 오늘 기사로 짤 노선 (기사 톤수에 맞춰 권역별 한도를 고른 것) */
  trips: PlannedVehicle[];
  /** 오늘 나오는 기사로 돌려 본 배정 (어림 시간) */
  preview: Assignment;
  /** 추천: 5톤 기사를 필요한 만큼 둔다고 할 때 */
  recommend: { drivers: number; trips: number; maxTripsPerDriver: number; underKg: number };
  durationOf: (v: PlannedVehicle, startMin?: number) => number;
  /** 실제 이동 시간표로 계산했는지 */
  realTravel: boolean;
};

/** 노선 안 약속 시간: 가장 이른 마감, 가장 늦은 시작 */
export function tripWindow(v: PlannedVehicle, byId: Record<string, Stop>): { to: number; from: number } {
  let to = Infinity;
  let from = 0;
  for (const s of v.stops) {
    const w = byId[s.stopId]?.timeWindow;
    if (w?.to != null) to = Math.min(to, w.to);
    if (w?.from != null) from = Math.max(from, w.from);
  }
  return { to, from };
}

/** 약속에 늦는 시간·기다리는 시간 합 */
export function windowCostOf(t: Timeline): { late: number; wait: number } {
  return { late: t.late.reduce((a, b) => a + b, 0), wait: t.wait.reduce((a, b) => a + b, 0) };
}

/** 약속 시간대에 맞춰 노선의 방문 순서를 다시 정한다 (시간대가 없는 노선은 그대로) */
export function reorderTrip(v: PlannedVehicle, byId: Record<string, Stop>, departMin: number, legMin: (a: LatLng, b: LatLng) => number): PlannedVehicle {
  if (!v.stops.some((s) => byId[s.stopId]?.timeWindow)) return v;
  const items = v.stops.map((s) => ({ ...s, coord: byId[s.stopId].coord!, window: byId[s.stopId].timeWindow, unloadMin: byId[s.stopId].unloadMin ?? 30 }));
  return { ...v, stops: orderForWindows(DEPOT.coord, items, departMin, legMin).map(({ stopId, pieceKg }) => ({ stopId, pieceKg })) };
}

export function buildPlan(input: PlanInput): Plan {
  const { stops, rules, maxStops, departMin } = input;
  const active = input.drivers.filter((d) => d.active);
  const byId = Object.fromEntries(stops.map((s) => [s.id, s]));
  // 직선 거리 어림은 실제 길(카카오)보다 짧게 나온다 (시험: 평택 노선 실제 236km·약 3.5시간 주행).
  // 계획 단계에서는 넉넉하게 잡아, 실제 배차 때 "마감 안에 못 돌아옴"이 덜 나오게 한다.
  const travelSec = input.travelSec;
  const legMin = travelSec ? (a: LatLng, b: LatLng) => Math.round(travelSec(a, b) / 60) : (a: LatLng, b: LatLng) => Math.round(estimateLeg(a, b).durationMin * DRIVE_MARGIN);
  const legsOf = (v: PlannedVehicle): Leg[] => {
    const pts = [DEPOT.coord, ...v.stops.map((s) => byId[s.stopId].coord!), DEPOT.coord];
    return pts.slice(1).map((p, i) => ({ distanceM: 0, durationMin: legMin(pts[i], p) }));
  };
  const tl = (v: PlannedVehicle, start: number) =>
    timeline(start, legsOf(v), v.stops.map((s) => byId[s.stopId].unloadMin ?? 30), v.stops.map((s) => byId[s.stopId].timeWindow));
  const durationOf = (v: PlannedVehicle, start = departMin) => tl(v, start).back - start;
  const urgentCount = (v: PlannedVehicle) => v.stops.filter((s) => input.isUrgent(s.stopId)).length;
  const windowOpts = {
    windowOf: (v: PlannedVehicle) => tripWindow(v, byId),
    windowCost: (v: PlannedVehicle, start: number) => windowCostOf(tl(v, start)),
  };
  const reorder = (list: PlannedVehicle[]) => list.map((v) => reorderTrip(v, byId, departMin, legMin));

  // 5톤 한도로 짠 노선 (추천과 권역별 합계 기준). 약속 시간대가 있는 노선은 방문 순서를 시간에 맞춘다.
  // 실제 이동 시간표가 있으면 그 시간으로 묶고 순서를 정한다 (같은 권역끼리만 묶는 것은 그대로).
  const dist = travelSec;
  const plan5 = reorder(planVehicles(stops, { depot: DEPOT.coord, maxStops, maxKg: TRUCK_MAX_KG, dist }).vehicles);

  // 오늘 기사 톤수에 맞춘 노선
  const caps = [...new Set(active.map((d) => d.capacityKg))].filter((c) => c < TRUCK_MAX_KG);
  const plans = [{ capKg: TRUCK_MAX_KG, vehicles: plan5 }, ...caps.map((c) => ({ capKg: c, vehicles: reorder(planVehicles(stops, { depot: DEPOT.coord, maxStops, maxKg: c, dist }).vehicles) }))];
  const trips = plan5.length ? chooseRegionPlans(plans, active, rules.tripsPerTruck).vehicles : [];
  const preview = assignTripsUrgentIfShort(trips, active, rules, { departMin, durationOf, urgentCount, ...windowOpts });

  // 추천: 5톤 기사를 필요한 만큼
  const rec = assignTripsUrgentIfShort(plan5, [], rules, { departMin, durationOf, urgentCount, ...windowOpts, grow: { capacityKg: TRUCK_MAX_KG } });
  const used = rec.trucks.filter((k) => k.trips.length > 0);

  const dayMin = (rules.endMin ?? 18 * 60) - departMin;
  const rows: RegionRow[] = REGIONS.map((r) => {
    const list = stops.filter((s) => s.regionId === r.id);
    const rt = plan5.filter((v) => v.regionId === r.id);
    const avg = rt.length ? rt.reduce((s, v) => s + durationOf(v), 0) / rt.length : 0;
    return {
      regionId: r.id,
      name: r.name,
      color: r.color,
      count: list.length,
      kg: list.reduce((s, x) => s + x.weightKg, 0),
      urgent: list.filter((s) => input.isUrgent(s.id)).length,
      trips: rt.length,
      stopsPerTrip: rt.length ? rt.reduce((s, v) => s + v.stops.length, 0) / rt.length : 0,
      avgTripMin: Math.round(avg),
      tripsPerDay: avg ? Math.max(1, Math.min(rules.tripsPerTruck, Math.floor((dayMin + rules.reloadMin) / (avg + rules.reloadMin)))) : 0,
    };
  }).filter((x) => x.count > 0);

  return {
    rows,
    totalKg: stops.reduce((s, x) => s + x.weightKg, 0),
    trips,
    preview,
    recommend: {
      drivers: used.length,
      trips: plan5.length,
      maxTripsPerDriver: Math.max(0, ...used.map((k) => k.trips.length)),
      underKg: plan5.filter((v) => v.loadKg <= 4500).length,
    },
    durationOf,
    realTravel: !!travelSec,
  };
}
