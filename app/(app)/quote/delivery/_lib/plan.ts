// 배차 계획: 발송 목록에서 고른 곳으로 권역별 합계, 추천(기사 몇 명·한 노선 몇 곳·하루 몇 노선),
// 오늘 나오는 기사로 돌려 본 결과를 만든다.
// 노선 묶기는 TMAP 으로 미리 받은 도로 거리(roadM)로 정한다.
// 시간은 노선마다 받은 TMAP 화물차 경로(그 노선이 출발하는 시각대의 교통 예측, realRoute)로 계산한다 — [이 계획으로 배차]와 같은 값.
// 2노선부터는 앞 노선이 돌아와 다시 실은 시각에 출발하므로, 그 시각으로 받은 경로를 쓴다 (tripStarts 로 알려 준다).
// 아직 못 받은 노선만 도로 거리 ÷ 평균 속도(도로 거리표가 없으면 직선 거리 × 1.5배)로 잠깐 어림한다.

import { DEPOT, REGIONS } from "./regions";
import { canCarry, DEFAULT_UNLOAD_MIN, estimateLeg, GOV_TRUCK_KG, isBigTruck, orderForWindows, planVehicles, planDay, roadMinutes, timeline, TRUCK_MAX_KG, type Rest, type RestSpot, type Timeline } from "./dispatch";
import { assignTripsUrgentIfShort, chooseRegionPlans, daySchedule, fitDrivers, isContract, maxTripsOf, type Assignment, type Driver, type FleetRules, type TripSchedule } from "./fleet";
import type { LatLng, Leg, PlannedVehicle, Stop } from "./types";
import { distanceM } from "./geo";

/** 계획 단계 주행 시간 여유 배수 */
export const DRIVE_MARGIN = 1.5;

/** 확정한 운행 (계획에서 다시 짜지 않고 그대로 둔다) */
export type LockedPlanTrip = PlannedVehicle & { truckId: string; tripNo: number; driverName: string };

export type PlanInput = {
  /** 이번에 짤 곳 (확정 운행에 실린 만큼은 뺀 것) */
  stops: Stop[];
  /** 확정 운행의 곳까지 모두 (시간 계산용). 없으면 stops */
  allStops?: Stop[];
  /** 확정 운행: 그 기사는 확정 운행을 다 돈 뒤부터 새 운행을 받는다. pinOf = 확정할 때 고정한 출발 시각 */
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
  /** 기준 출발지 좌표 (1번째 출발지, _lib/depots.ts). 없으면 기본 창고. 계획은 모든 운행을 이곳 기준으로 어림한다 */
  depot?: LatLng;
  /**
   * 노선마다 받아 둔 실제 경로 (TMAP 화물차). legs 는 order(있으면) 순서 기준. 없으면 그 노선은 어림.
   * startMin 을 주면 그 시각에 출발할 때의 경로 (아직 못 받았으면 가장 가까운 시각 것)
   */
  realRoute?: (v: PlannedVehicle, startMin?: number) => { legs: Leg[]; order?: string[]; /** false = 그 시각대 것을 아직 못 받아 가까운 시각 것 */ exact?: boolean } | undefined;
};

/** 권역별 곳 수·무게 (보기용. 묶는 기준이 아니다) */
export type RegionRow = {
  regionId: string;
  name: string;
  color: string;
  count: number;
  kg: number;
  urgent: number;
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
   * 오늘 나오는 기사로 다 못 가거나 약속에 늦는 운행이 있을 때 고치는 법 (없으면 null).
   * twice: 2번 돌면 되는 기사님 (톤수·마감·약속까지 보고 한 명씩 늘려 본 것).
   * short: 그래도 모자라 더 필요한 5톤 기사 수 (용달 부르기).
   * late: 지금 약속에 늦는 운행 수 / stillLate: 기사를 늘려도 늦는 운행 수 (담당자가 보낼지 고른다)
   */
  fix: { twice: Driver[]; short: number; late: number; stillLate: number } | null;
  /**
   * 지금보다 적은 기사로도 다 되면 그 수 (없으면 null). 기사별 '오늘 최대'·톤수·마감·약속까지 보고
   * fitDrivers 로 줄여 본 기사로 실제 배정해 본다. [n명으로도 됨 · 맞추기] 버튼이 이 수로 맞춘다.
   */
  fewer: number | null;
  /** 노선마다 실제 출발 시각 (오늘 기사 배정 + 추천 배정). 이 시각대 경로를 받아 둬야 정확하다 */
  tripStarts: { v: PlannedVehicle; start: number }[];
  /** 모든 노선의 시간이 실제 경로로 계산됐는지 */
  realReady: boolean;
  /** 기사별 확정 운행 (화면에 잠금으로 보인다). sched = 운행 id → 출발 · 쉬는 자리 */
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
export function reorderTrip(v: PlannedVehicle, byId: Record<string, Stop>, departMin: number, legMin: (a: LatLng, b: LatLng) => number, depot: LatLng = DEPOT.coord): PlannedVehicle {
  if (!v.stops.some((s) => byId[s.stopId]?.timeWindow)) return v;
  const items = v.stops.map((s) => ({ ...s, coord: byId[s.stopId].coord!, window: byId[s.stopId].timeWindow, unloadMin: byId[s.stopId].unloadMin ?? DEFAULT_UNLOAD_MIN }));
  return { ...v, stops: orderForWindows(depot, items, departMin, legMin).map(({ stopId, pieceKg }) => ({ stopId, pieceKg })) };
}

/** 못 가는 운행 1개를 늦는 운행보다 훨씬 크게 친다 */
const badOf = (a: Assignment) => a.unassigned.length * 1000 + a.late.length;
/** 2번 돌기·용달로 고칠 수 있는 것만 (큰 차가 없어 못 가는 관공서는 빼고 센다) */
const fixableOf = (a: Assignment) => badOf(a) - a.unassigned.filter((u) => u.noBig).length * 1000;

/** 운행 둘의 곳을 한 운행으로 (같은 곳의 나뉜 조각은 합친다). 순서는 a → b 와 b → a 중 짧은 쪽 */
export function joinTrips(a: PlannedVehicle, b: PlannedVehicle, capacityKg: number, lengthOf: (stopIds: string[]) => number): PlannedVehicle {
  const join = (x: PlannedVehicle, y: PlannedVehicle) => {
    const out: PlannedVehicle["stops"] = [];
    for (const s of [...x.stops, ...y.stops]) {
      const same = out.find((o) => o.stopId === s.stopId);
      if (same) same.pieceKg += s.pieceKg;
      else out.push({ ...s });
    }
    return out;
  };
  const ab = join(a, b);
  const ba = join(b, a);
  const stops = lengthOf(ba.map((s) => s.stopId)) < lengthOf(ab.map((s) => s.stopId)) ? ba : ab;
  const loadKg = a.loadKg + b.loadKg;
  return { ...a, groupId: undefined, type: loadKg > 4500 ? "5톤" : a.type, capacityKg, loadKg, stops };
}

/**
 * 같은 기사가 운행 둘을 받았는데 합쳐도 그 차에 다 실리면 한 운행으로 합친다:
 * 처음에 창고에서 다 싣고, 창고에 돌아오지 않고 쭉 배달한다 (2026-12-09).
 * 못 가는 운행(기사 부족)도 어느 기사 운행에 합쳐 다 실리면 합쳐 본다 (그러면 2번 돌지 않아도 된다).
 * 합친 운행도 근교 묶기(15km) 안이어야 한다 (회의: 한 운행 안 아파트끼리 3~15km). withinSpan 으로 본다 (2026-12-10).
 * 그다음 차에 실리는지 · 시간 안에 되는지 본다.
 * 합친 뒤 다시 나눠 봐서 못 가는 · 늦는 운행이 늘면 안 합친다(못 가는 운행을 합칠 때는 줄어야 합친다). 혼자 가는 운행(지하 · 독차)은 안 합친다
 */
export function mergeSameDriver(
  trips: PlannedVehicle[],
  asg: Assignment,
  assign: (list: PlannedVehicle[]) => Assignment,
  lengthOf: (stopIds: string[]) => number,
  maxStops?: number,
  /** 합친 운행의 곳들이 서로 근교 거리 안인가. 없으면 거리는 안 본다 (시험용) */
  withinSpan?: (stopIds: string[]) => boolean,
): { trips: PlannedVehicle[]; asg: Assignment } {
  let cur = trips;
  let a = asg;
  for (let guard = 0; guard < 20; guard++) {
    const byId = Object.fromEntries(cur.map((v) => [v.id, v]));
    let next: { trips: PlannedVehicle[]; asg: Assignment } | null = null;
    const left = a.unassigned.map((u) => byId[u.tripId]).filter((v): v is PlannedVehicle => !!v);
    for (const k of a.trucks) {
      const vs = k.trips.map((id) => byId[id]).filter((v): v is PlannedVehicle => !!v);
      // 같은 기사 운행 이웃끼리, 그다음 그 기사 운행 + 못 가는 운행
      const pairs: [PlannedVehicle, PlannedVehicle, boolean][] = [...vs.slice(1).map((y, i) => [vs[i], y, false] as [PlannedVehicle, PlannedVehicle, boolean]), ...vs.flatMap((x) => left.map((y) => [x, y, true] as [PlannedVehicle, PlannedVehicle, boolean]))];
      for (const [x, y, fromLeft] of pairs) {
        if (x.solo || y.solo || !canCarry(k.capacityKg, x.loadKg + y.loadKg)) continue;
        const merged = joinTrips(x, y, k.capacityKg, lengthOf);
        if (maxStops && merged.stops.length > maxStops) continue;
        if (withinSpan && !withinSpan(merged.stops.map((x) => x.stopId))) continue;
        const list = cur.flatMap((v) => (v.id === x.id ? [merged] : v.id === y.id ? [] : [v]));
        const na = assign(list);
        if (fromLeft ? badOf(na) < badOf(a) : badOf(na) <= badOf(a)) {
          next = { trips: list, asg: na };
          break;
        }
      }
      if (next) break;
    }
    if (!next) break;
    cur = next.trips;
    a = next.asg;
  }
  return { trips: cur, asg: a };
}

/**
 * 곳들이 서로 모두 근교 거리(km) 안인가 (planVehicles 의 근교 묶기와 같은 기준: 두 방향 중 짧은 쪽).
 * 좌표가 없는 곳은 거리를 안 본다. maxSpanKm 가 0 이나 없으면 언제나 true.
 */
export function spanCheck(maxSpanKm: number | undefined, coordOf: (id: string) => LatLng | null | undefined, dist: (a: LatLng, b: LatLng) => number = distanceM) {
  const maxM = maxSpanKm ? maxSpanKm * 1000 : 0;
  return (ids: string[]): boolean => {
    if (!maxM) return true;
    const pts = ids.map(coordOf).filter((c): c is LatLng => !!c);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.min(dist(pts[i], pts[j]), dist(pts[j], pts[i])) > maxM) return false;
    return true;
  };
}

export function buildPlan(input: PlanInput): Plan {
  const { stops, rules, maxStops, departMin } = input;
  const depot = input.depot ?? DEPOT.coord;
  const active = input.drivers.filter((d) => d.active);
  const byId = Object.fromEntries((input.allStops ?? stops).map((s) => [s.id, s]));
  // 직선 거리 어림은 실제 길(카카오)보다 짧게 나온다 (시험: 평택 노선 실제 236km·약 3.5시간 주행).
  // 계획 단계에서는 넉넉하게 잡아, 실제 배차 때 "마감 안에 못 돌아옴"이 덜 나오게 한다.
  const roadM = input.roadM;
  const legMin = roadM ? (a: LatLng, b: LatLng) => Math.round(roadMinutes(roadM(a, b))) : (a: LatLng, b: LatLng) => Math.round(estimateLeg(a, b).durationMin * DRIVE_MARGIN);
  const legsOf = (v: PlannedVehicle, start: number): Leg[] => {
    const real = input.realRoute?.(v, start);
    if (real && real.legs.length === v.stops.length + 1) return real.legs;
    const pts = [depot, ...v.stops.map((s) => byId[s.stopId].coord!), depot];
    return pts.slice(1).map((p, i) => ({ distanceM: 0, durationMin: legMin(pts[i], p) }));
  };
  const tl = (v: PlannedVehicle, start: number, spot: RestSpot | null = null) =>
    timeline(start, legsOf(v, start), v.stops.map((s) => byId[s.stopId].unloadMin ?? DEFAULT_UNLOAD_MIN), v.stops.map((s) => byId[s.stopId].timeWindow), spot);
  const day = { rest: rules.rest ?? null, tl };
  // 확정 운행: 확정한 그대로 (순서 · 고정 출발). 그 기사는 다 돌고 와서 상차한 뒤부터 새 운행을 받는다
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
  const reorder = (list: PlannedVehicle[]) => list.map((v) => realOrder(reorderTrip(v, byId, departMin, legMin, depot)));

  // 5톤 한도로 짠 노선 (추천 기준). 약속 시간대가 있는 노선은 방문 순서를 시간에 맞춘다.
  // 권역으로 나누지 않고 가까운 곳끼리 묶는다. 도로 거리표가 있으면 도로 거리로 묶고 순서를 정한다. 근교 묶기도 도로 거리.
  const dist = roadM;
  const maxSpanKm = input.maxSpanKm;
  const spanDist = roadM;
  // 관공서 한 곳은 오늘 켠 큰 차 톤수로 나눈다 (없으면 25톤)
  const govKg = Math.max(0, ...active.filter((d) => isBigTruck(d.capacityKg)).map((d) => d.capacityKg)) || GOV_TRUCK_KG;
  const plan5 = reorder(planVehicles(stops, { depot, maxStops, maxKg: TRUCK_MAX_KG, govKg, dist, maxSpanKm, spanDist }).vehicles);

  // 오늘 기사 톤수에 맞춘 노선. 한 곳이 너무 무거우면 오늘 켜진 차 중 가장 큰 톤수씩 떼어 보낸다
  const caps = [...new Set(active.map((d) => d.capacityKg))].filter((c) => c < TRUCK_MAX_KG);
  const splitKg = Math.min(TRUCK_MAX_KG, Math.max(0, ...active.filter((d) => !isBigTruck(d.capacityKg)).map((d) => d.capacityKg))) || TRUCK_MAX_KG;
  const plans = [
    { capKg: TRUCK_MAX_KG, vehicles: plan5 },
    ...caps.map((c) => ({ capKg: c, vehicles: reorder(planVehicles(stops, { depot, maxStops, maxKg: c, splitKg, govKg, dist, maxSpanKm, spanDist }).vehicles) })),
  ];
  const chosen = plan5.length ? chooseRegionPlans(plans, active.filter((d) => !isBigTruck(d.capacityKg)), rules.tripsPerTruck, rules.tripsOf).vehicles : [];
  const assignOpts = { departMin, durationOf, urgentCount, ...windowOpts, taken };
  // 같은 기사 운행 둘이 한 차에 다 실리면 합친다 (처음에 다 싣고 창고에 안 돌아옴)
  const lengthOf = (ids: string[]) => {
    const pts = [depot, ...ids.map((id) => byId[id].coord!), depot];
    return pts.slice(1).reduce((m, p, i) => m + legMin(pts[i], p), 0);
  };
  const { trips, asg: preview } = mergeSameDriver(chosen, assignTripsUrgentIfShort(chosen, active, rules, assignOpts), (list) => assignTripsUrgentIfShort(list, active, rules, assignOpts), lengthOf, maxStops, spanCheck(maxSpanKm, (id) => byId[id]?.coord, spanDist ?? distanceM));

  // 추천: 5톤 기사를 필요한 만큼
  const rec = assignTripsUrgentIfShort(plan5, [], rules, { departMin, durationOf, urgentCount, ...windowOpts, grow: { capacityKg: TRUCK_MAX_KG } });
  const used = rec.trucks.filter((k) => k.trips.length > 0);

  // 오늘 나오는 기사(담당자가 먼저 고름)로 다 못 가거나 약속에 늦으면 이 순서로 해결을 찾는다:
  //  1) 기사님 2번 돌기 (보통 하루 1번. 가장 많이 나아지는 기사님부터 하나씩)  2) 그래도 남으면 용달 몇 명 (회당 운임이라 마지막)
  // 고르지 않은 기사는 그날 못 나오는 분이라 켜라고 하지 않는다
  let fix: Plan["fix"] = null;
  if (fixableOf(preview) > 0) {
    const asgOpts = { departMin, durationOf, urgentCount, ...windowOpts, taken };
    let tripsOf = { ...rules.tripsOf };
    const left = (list: Driver[], t = tripsOf) => fixableOf(assignTripsUrgentIfShort(trips, list, { ...rules, tripsOf: t }, asgOpts));
    const on = [...active];
    let now = fixableOf(preview);
    // 켠 기사님 중 오늘 1번인 분을 2번으로 늘려 본다
    const twice: Driver[] = [];
    while (now > 0) {
      let best: { d: Driver; n: number } | null = null;
      for (const d of on) {
        if (isContract(d) || maxTripsOf({ ...rules, tripsOf }, d.id) >= 2) continue;
        const n = left(on, { ...tripsOf, [d.id]: 2 });
        if (n < now && (!best || n < best.n)) best = { d, n };
      }
      if (!best) break;
      twice.push(best.d);
      tripsOf = { ...tripsOf, [best.d.id]: 2 };
      now = best.n;
    }
    // 그래도 남으면 새 5톤 기사(용달)를 더해 본다. 새 기사로도 늦는 운행은 누가 가도 늦는 것
    const grown = now > 0 ? assignTripsUrgentIfShort(trips, on, { ...rules, tripsOf }, { ...asgOpts, grow: { capacityKg: TRUCK_MAX_KG } }) : null;
    const short = grown ? grown.trucks.filter((k) => k.id.startsWith("추가-") && k.trips.length > 0).length : 0;
    fix = { twice, short, late: preview.late.length, stillLate: grown ? grown.late.length : now };
  }
  // 지금보다 적은 기사로도 다 되는지: 추천 수부터 한 명씩 늘려 보며, 줄인 기사로 못 가는·늦는 운행이 없는 가장 작은 수
  // (추천은 설정 줄 하루 최대로 센다. 기사별 '오늘 최대'로 줄였으면 추천 수로는 모자랄 수 있다)
  let fewer: number | null = null;
  if (badOf(preview) === 0) {
    const asgOpts = { departMin, durationOf, urgentCount, ...windowOpts, taken };
    for (let k = Math.max(1, used.length); k < active.length; k++) {
      const kept = fitDrivers(input.drivers, k).filter((d) => d.active);
      if (Object.keys(locked).some((id) => !kept.some((d) => d.id === id))) continue;
      if (badOf(assignTripsUrgentIfShort(trips, kept, rules, asgOpts)) === 0) {
        fewer = k;
        break;
      }
    }
  }
  const startsOf = (asg: Assignment, list: PlannedVehicle[], tk?: typeof taken) => {
    const byTrip = Object.fromEntries(list.map((v) => [v.id, v]));
    return Object.entries(tripStartsOf(asg, byTrip, departMin, rules.reloadMin, durationOf, tk, day)).map(([id, start]) => ({ v: byTrip[id], start }));
  };
  const tripStarts = [...startsOf(preview, trips, taken), ...startsOf(rec, plan5), ...lockedTrips.map((v) => ({ v, start: lockedSched[v.id].start }))];

  // 권역별 곳 수 (보기용). 권역을 모르는 곳도 묶이므로 따로 센다
  const rowOf = (regionId: string, name: string, color: string): RegionRow => {
    const list = stops.filter((s) => (s.regionId ?? "") === regionId);
    return {
      regionId,
      name,
      color,
      count: list.length,
      kg: list.reduce((s, x) => s + x.weightKg, 0),
      urgent: list.filter((s) => input.isUrgent(s.id)).length,
    };
  };
  const rows: RegionRow[] = [...REGIONS.map((r) => rowOf(r.id, r.name, r.color)), rowOf("", "권역 없음", "#98a2b3")].filter((x) => x.count > 0);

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
    fewer,
    realReady: !!input.realRoute && [...lockedTrips, ...trips, ...plan5].every((v) => !!input.realRoute!(v)) && tripStarts.every((x) => input.realRoute!(x.v, x.start)?.exact !== false),
    locked,
  };
}
