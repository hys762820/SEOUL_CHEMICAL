// 배차 계획: 발송 목록에서 고른 곳으로 권역별 합계, 추천(기사 몇 명·한 노선 몇 곳·하루 몇 노선),
// 오늘 나오는 기사로 돌려 본 결과를 만든다.
// 노선 묶기는 TMAP 으로 미리 받은 도로 거리(roadM)로 정한다.
// 시간은 노선마다 받은 TMAP 화물차 경로(그 노선이 출발하는 시각대의 교통 예측, realRoute)로 계산한다 — [이 계획으로 배차]와 같은 값.
// 2노선부터는 앞 노선이 돌아와 다시 실은 시각에 출발하므로, 그 시각으로 받은 경로를 쓴다 (tripStarts 로 알려 준다).
// 아직 못 받은 노선만 도로 거리 ÷ 평균 속도(도로 거리표가 없으면 직선 거리 × 1.5배)로 잠깐 어림한다.

import { DEPOT, REGIONS } from "./regions";
import { estimateLeg, orderForWindows, planVehicles, planDay, roadMinutes, timeline, TRUCK_MAX_KG, type Rest, type RestSpot, type Timeline } from "./dispatch";
import { assignTripsUrgentIfShort, chooseRegionPlans, daySchedule, type Assignment, type Driver, type FleetRules, type TripSchedule } from "./fleet";
import type { LatLng, Leg, PlannedVehicle, Stop } from "./types";

/** 계획 단계 주행 시간 여유 배수 */
export const DRIVE_MARGIN = 1.5;

/** 확정한 회전 (계획에서 다시 짜지 않고 그대로 둔다) */
export type LockedPlanTrip = PlannedVehicle & { truckId: string; tripNo: number; driverName: string };

export type PlanInput = {
  /** 이번에 짤 곳 (확정 회전에 실린 만큼은 뺀 것) */
  stops: Stop[];
  /** 확정 회전의 곳까지 모두 (시간 계산용). 없으면 stops */
  allStops?: Stop[];
  /** 확정 회전: 그 기사는 확정 회전을 다 돈 뒤부터 새 회전을 받는다. pinOf = 확정할 때 고정한 출발 시각 */
  locked?: { trips: LockedPlanTrip[]; pinOf: (truckId: string, tripNo: number) => number | undefined };
  drivers: Driver[];
  rules: FleetRules;
  maxStops: number;
  departMin: number;
  isUrgent: (stopId: string) => boolean;
  /** 두 좌표 사이 도로 거리(m). 없으면 직선 거리로 어림 */
  roadM?: (a: LatLng, b: LatLng) => number;
  /** 한 노선 안 아파트끼리 최대 거리(km, 도로 거리표가 있으면 도로 거리). 0 이면 제한 없음 */
  maxSpanKm?: number;
  /**
   * 노선마다 받아 둔 실제 경로 (TMAP 화물차). legs 는 order(있으면) 순서 기준. 없으면 그 노선은 어림.
   * startMin 을 주면 그 시각에 출발할 때의 경로 (아직 못 받았으면 가장 가까운 시각 것)
   */
  realRoute?: (v: PlannedVehicle, startMin?: number) => { legs: Leg[]; order?: string[]; /** false = 그 시각대 것을 아직 못 받아 가까운 시각 것 */ exact?: boolean } | undefined;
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
  /** startMin 에 출발하면 아파트마다 도착 어림 시각(분)과 창고 복귀 시각 */
  timesOf: (v: PlannedVehicle, startMin: number) => { arrive: number[]; back: number; rest: Timeline["rest"] };
  /** 도로 거리표로 계산했는지 */
  realTravel: boolean;
  /** 실제 경로를 받아야 하는 노선 (오늘 기사용 + 추천용, 중복 포함 가능) */
  routeTrips: PlannedVehicle[];
  /**
   * 지금 켠 기사로 다 못 갈 때 고치는 법 (없으면 null).
   * turnOn: 꺼진 기사 중 켜면 되는 기사 (정직원 먼저, 톤수·마감까지 보고 한 명씩 더해 본 것).
   * short: 그 기사를 다 켜도 모자라 더 필요한 5톤 기사 수.
   */
  fix: { turnOn: Driver[]; short: number } | null;
  /** 노선마다 실제 출발 시각 (오늘 기사 배정 + 추천 배정). 이 시각대 경로를 받아 둬야 정확하다 */
  tripStarts: { v: PlannedVehicle; start: number }[];
  /** 모든 노선의 시간이 실제 경로로 계산됐는지 */
  realReady: boolean;
  /** 기사별 확정 회전 (화면에 잠금으로 보인다). sched = 회전 id → 출발 · 쉬는 자리 */
  locked: Record<string, { trips: LockedPlanTrip[]; sched: Record<string, TripSchedule>; back: number }>;
};

/**
 * 배정 결과에서 노선마다 출발 시각. assignTrips 와 같은 규칙:
 * 첫 노선은 departMin (확정 노선이 있으면 그 복귀 + 상차), 다음 노선은 앞 노선 복귀 + 상차.
 */
export function tripStartsOf(
  asg: Assignment,
  tripById: Record<string, PlannedVehicle>,
  departMin: number,
  reloadMin: number,
  durationOf: (v: PlannedVehicle, startMin: number) => number,
  taken?: Record<string, { trips: number; endMin: number; restDone?: boolean }>,
  /** 휴식: 있으면 기사 하루로 쉬는 자리를 정해 출발 시각을 낸다 (planDay) */
  day?: { rest: Rest | null; tl: (v: PlannedVehicle, startMin: number, spot: RestSpot | null) => Timeline },
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of asg.trucks) {
    const t = taken?.[k.id];
    // 기사 하루로 출발 시각을 낸다 (휴식 자리 · 약속까지 오래 기다리면 늦게 출발, planDay)
    if (day) {
      const list = k.trips.map((id) => tripById[id]).filter((v): v is PlannedVehicle => !!v);
      const d = planDay({
        count: list.length,
        firstStart: t ? t.endMin + reloadMin : departMin,
        prevBack: t?.endMin ?? null,
        reloadMin,
        rest: t?.restDone ? null : day.rest,
        tl: (i, start, spot) => day.tl(list[i], start, spot),
      });
      list.forEach((v, i) => (out[v.id] = d.starts[i]));
      continue;
    }
    let at = t ? t.endMin + reloadMin : departMin;
    for (const id of k.trips) {
      const v = tripById[id];
      if (!v) continue;
      out[id] = at;
      at += durationOf(v, at) + reloadMin;
    }
  }
  return out;
}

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
  const byId = Object.fromEntries((input.allStops ?? stops).map((s) => [s.id, s]));
  // 직선 거리 어림은 실제 길(카카오)보다 짧게 나온다 (시험: 평택 노선 실제 236km·약 3.5시간 주행).
  // 계획 단계에서는 넉넉하게 잡아, 실제 배차 때 "마감 안에 못 돌아옴"이 덜 나오게 한다.
  const roadM = input.roadM;
  const legMin = roadM ? (a: LatLng, b: LatLng) => Math.round(roadMinutes(roadM(a, b))) : (a: LatLng, b: LatLng) => Math.round(estimateLeg(a, b).durationMin * DRIVE_MARGIN);
  const legsOf = (v: PlannedVehicle, start: number): Leg[] => {
    const real = input.realRoute?.(v, start);
    if (real && real.legs.length === v.stops.length + 1) return real.legs;
    const pts = [DEPOT.coord, ...v.stops.map((s) => byId[s.stopId].coord!), DEPOT.coord];
    return pts.slice(1).map((p, i) => ({ distanceM: 0, durationMin: legMin(pts[i], p) }));
  };
  const tl = (v: PlannedVehicle, start: number, spot: RestSpot | null = null) =>
    timeline(start, legsOf(v, start), v.stops.map((s) => byId[s.stopId].unloadMin ?? 30), v.stops.map((s) => byId[s.stopId].timeWindow), spot);
  const day = { rest: rules.rest ?? null, tl };
  // 확정 회전: 확정한 그대로 (순서 · 고정 출발). 그 기사는 다 돌고 와서 상차한 뒤부터 새 회전을 받는다
  const lockedTrips = input.locked?.trips ?? [];
  const lockedById = Object.fromEntries(lockedTrips.map((v) => [v.id, v]));
  const lockedSched = daySchedule(
    lockedTrips.map((v) => ({ ...v, locked: true })),
    departMin,
    rules.reloadMin,
    rules.rest ?? null,
    (id, start, spot) => tl(lockedById[id], start, spot),
    (id) => input.locked?.pinOf(lockedById[id].truckId, lockedById[id].tripNo),
  );
  const taken: Record<string, { trips: number; endMin: number; restDone: boolean }> = {};
  const locked: Plan["locked"] = {};
  for (const v of [...lockedTrips].sort((a, b) => a.tripNo - b.tripNo)) {
    const x = lockedSched[v.id];
    const back = tl(v, x.start, x.spot).back;
    const g = (locked[v.truckId] ??= { trips: [], sched: {}, back });
    g.trips.push(v);
    g.sched[v.id] = x;
    g.back = back;
    const restDone = lockedTrips.some((o) => o.truckId === v.truckId && (lockedSched[o.id].spot || lockedSched[o.id].depotRest));
    taken[v.truckId] = { trips: v.tripNo, endMin: back, restDone };
  }
  const durationOf = (v: PlannedVehicle, start = departMin) => tl(v, start).back - start;
  const urgentCount = (v: PlannedVehicle) => v.stops.filter((s) => input.isUrgent(s.stopId)).length;
  const windowOpts = {
    windowOf: (v: PlannedVehicle) => tripWindow(v, byId),
    windowCost: (v: PlannedVehicle, start: number) => windowCostOf(tl(v, start)),
    timelineOf: tl,
  };
  // 실제 경로가 방문 순서를 바꿨으면 그 순서로 (legs 가 그 순서 기준)
  const realOrder = (v: PlannedVehicle): PlannedVehicle => {
    const order = input.realRoute?.(v)?.order;
    if (!order || order.length !== v.stops.length) return v;
    const by = new Map(v.stops.map((x) => [x.stopId, x]));
    const next = order.map((id) => by.get(id)).filter((x): x is PlannedVehicle["stops"][number] => !!x);
    return next.length === v.stops.length ? { ...v, stops: next } : v;
  };
  const reorder = (list: PlannedVehicle[]) => list.map((v) => realOrder(reorderTrip(v, byId, departMin, legMin)));

  // 5톤 한도로 짠 노선 (추천과 권역별 합계 기준). 약속 시간대가 있는 노선은 방문 순서를 시간에 맞춘다.
  // 도로 거리표가 있으면 도로 거리로 묶고 순서를 정한다 (같은 권역끼리만 묶는 것은 그대로). 근교 묶기도 도로 거리.
  const dist = roadM;
  const maxSpanKm = input.maxSpanKm;
  const spanDist = roadM;
  const plan5 = reorder(planVehicles(stops, { depot: DEPOT.coord, maxStops, maxKg: TRUCK_MAX_KG, dist, maxSpanKm, spanDist }).vehicles);

  // 오늘 기사 톤수에 맞춘 노선
  const caps = [...new Set(active.map((d) => d.capacityKg))].filter((c) => c < TRUCK_MAX_KG);
  const plans = [{ capKg: TRUCK_MAX_KG, vehicles: plan5 }, ...caps.map((c) => ({ capKg: c, vehicles: reorder(planVehicles(stops, { depot: DEPOT.coord, maxStops, maxKg: c, dist, maxSpanKm, spanDist }).vehicles) }))];
  const trips = plan5.length ? chooseRegionPlans(plans, active, rules.tripsPerTruck).vehicles : [];
  const preview = assignTripsUrgentIfShort(trips, active, rules, { departMin, durationOf, urgentCount, ...windowOpts, taken });

  // 추천: 5톤 기사를 필요한 만큼
  const rec = assignTripsUrgentIfShort(plan5, [], rules, { departMin, durationOf, urgentCount, ...windowOpts, grow: { capacityKg: TRUCK_MAX_KG } });
  const used = rec.trucks.filter((k) => k.trips.length > 0);

  // 지금 켠 기사로 다 못 가면: 꺼진 기사를 한 명씩 더해 보며 남는 노선이 가장 많이 주는 기사를 고른다
  let fix: Plan["fix"] = null;
  if (preview.unassigned.length > 0) {
    const asgOpts = { departMin, durationOf, urgentCount, ...windowOpts, taken };
    const left = (list: Driver[]) => assignTripsUrgentIfShort(trips, list, rules, asgOpts).unassigned.length;
    const rank = (d: Driver) => (d.employment === "contract" ? 1 : 0);
    const off = input.drivers.filter((d) => !d.active).sort((a, b) => rank(a) - rank(b) || b.capacityKg - a.capacityKg);
    const on = [...active];
    const turnOn: Driver[] = [];
    let now = preview.unassigned.length;
    while (now > 0) {
      let best: { d: Driver; n: number } | null = null;
      for (const d of off) {
        if (turnOn.includes(d)) continue;
        const n = left([...on, d]);
        if (n < now && (!best || n < best.n)) best = { d, n };
      }
      if (!best) break;
      turnOn.push(best.d);
      on.push(best.d);
      now = best.n;
    }
    const short = now > 0 ? assignTripsUrgentIfShort(trips, on, rules, { ...asgOpts, grow: { capacityKg: TRUCK_MAX_KG } }).trucks.filter((k) => k.id.startsWith("추가-") && k.trips.length > 0).length : 0;
    fix = { turnOn, short };
  }
  const startsOf = (asg: Assignment, list: PlannedVehicle[], tk?: typeof taken) => {
    const byTrip = Object.fromEntries(list.map((v) => [v.id, v]));
    return Object.entries(tripStartsOf(asg, byTrip, departMin, rules.reloadMin, durationOf, tk, day)).map(([id, start]) => ({ v: byTrip[id], start }));
  };
  const tripStarts = [...startsOf(preview, trips, taken), ...startsOf(rec, plan5), ...lockedTrips.map((v) => ({ v, start: lockedSched[v.id].start }))];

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
    timesOf: (v, start) => {
      const t = tl(v, start);
      return { arrive: t.arrive, back: t.back, rest: t.rest };
    },
    realTravel: !!roadM,
    routeTrips: [...lockedTrips, ...trips, ...plan5],
    tripStarts,
    fix,
    realReady: !!input.realRoute && [...lockedTrips, ...trips, ...plan5].every((v) => !!input.realRoute!(v)) && tripStarts.every((x) => input.realRoute!(x.v, x.start)?.exact !== false),
    locked,
  };
}
