// 출발지(창고). 창고는 품목마다 고르고 (배차 계획 맨 위 '출고 창고', line-depots.ts), 운행마다 들를 창고는
// 그 운행에 든 품목들의 창고로 정한다 (2026-12-09). 기본 창고는 없다.
// 목록은 배차 계획 → 창고 관리 (표 quote_delivery_depots, depot-db.ts).
// 좌표는 저장하지 않고 쓸 때 주소로 찾는다 (카카오 약관). 목록이 비면 코드의 창고(DEPOT)로 거리만 어림한다.

import { distanceM, estimateLeg } from "./dispatch";
import { DEPOT } from "./regions";
import type { LatLng, Leg } from "./types";

/** 시각 구간 (자정부터 분) */
export type MinRange = { from: number; to: number };
export type Depot = {
  id: string;
  name: string;
  address: string;
  isDefault: boolean;
  /** 상차 가능 시간. 없으면 시간 제한 없음 */
  hours?: MinRange | null;
  /** 상차 안 되는 점심. 없으면 점심에도 됨 */
  lunch?: MinRange | null;
  /** 상차 걸리는 시간(분). 없으면 운행 사이 상차 시간 */
  loadMin?: number | null;
};
/** 좌표까지 찾은 출발지 */
export type DepotAt = Depot & { coord: LatLng };

/** 목록이 비었을 때 거리 어림에 쓰는 창고 */
export const BUILTIN_DEPOT: DepotAt = { id: "builtin", name: DEPOT.name, address: DEPOT.address, isDefault: true, coord: DEPOT.coord };

/** id → 좌표까지 찾은 출발지 (없으면 목록 첫 창고) */
export function depotAt(id: string | undefined, list: DepotAt[]): DepotAt {
  return list.find((d) => d.id === id) ?? list[0] ?? BUILTIN_DEPOT;
}

/**
 * 운행마다 출발 창고 · 더 들러 싣는 창고 · 다음 곳을 붙이고 첫 구간(창고들 → 첫 곳) · 마지막 구간(마지막 곳 → 다음 운행 출발 창고)을 맞춘다.
 * 들를 창고 = 이 운행에 든 곳들의 품목 창고 (needOf). 차에 다 실리는 만큼만 한 운행이므로 창고를 다 들러 싣고 배달한다.
 * 들르는 순서는 첫 곳까지 가장 짧은 순서 (보통 첫 곳에서 먼 창고부터). 배차 결과에서 이 운행 출발 창고를 고르면(depotPick) 그곳부터.
 * 경로는 기준 창고(base)로 받으므로, 기준과 다르면 그 구간만 직선 어림(estimateLeg)으로 바꾼다. 다시 기준이면 받아 둔 구간(depotBase).
 * 같은 기사의 운행은 운행 번호 순서로 이어진다. 마지막 운행 뒤에는 그 운행 출발 창고로 돌아가는 것으로 본다 (보통 퇴근).
 */
export function applyDepots<V extends {
  id: string;
  truckId?: string;
  tripNo?: number;
  stops: { stopId: string }[];
  legs: Leg[];
  depot?: { id: string; name: string; address: string };
  end?: { id: string; name: string; address: string };
  depotPick?: string;
  depotBase?: { key: string; first: Leg; last: Leg };
  pickups?: { id: string; name: string; address: string }[];
  depotVisits?: DepotVisit[];
}>(
  list: V[],
  o: {
    depots: DepotAt[];
    /** 경로 · 거리표를 받은 기준 창고 id */
    baseId?: string;
    coordOf: (stopId: string) => LatLng | null | undefined;
    /** 이 곳 품목을 싣는 창고 id 들 (line-depots.ts stopDepotIds) */
    needOf?: (stopId: string) => string[];
    /** 창고 한 곳 더 들러 싣는 시간(분). 기본 30 */
    loadMin?: number;
  },
): V[] {
  const base = depotAt(o.baseId, o.depots);
  const brief = (d: DepotAt) => ({ id: d.id, name: d.name, address: d.address });
  const plan = new Map(list.map((v) => [v.id, visitsOf(v, o, base)] as const));
  return list.map((v) => {
    if (!v.stops.length || v.legs.length !== v.stops.length + 1) return v;
    const visits = plan.get(v.id)!;
    const start = visits[0];
    const pickups = visits.slice(1);
    const next = list
      .filter((x) => x.truckId && x.truckId === v.truckId && (x.tripNo ?? 1) > (v.tripNo ?? 1))
      .sort((a, b) => (a.tripNo ?? 1) - (b.tripNo ?? 1))[0];
    const end = next ? plan.get(next.id)![0] : start;
    const firstId = v.stops[0].stopId;
    const lastId = v.stops[v.stops.length - 1].stopId;
    const key = `${firstId}|${lastId}`;
    const n = v.stops.length;
    const kept = v.depotBase?.key === key ? v.depotBase : { key, first: v.legs[0], last: v.legs[n] };
    const est = (a: LatLng | null | undefined, b: LatLng | null | undefined, fallback: Leg) => (a && b ? estimateLeg(a, b) : fallback);
    const loadOf = (d: DepotAt) => d.loadMin ?? o.loadMin ?? 30;
    const first = pickups.length
      ? chainLeg([start.coord, ...pickups.map((d) => d.coord), o.coordOf(firstId)], pickups.reduce((m, d) => m + loadOf(d), 0), kept.first)
      : start.id === base.id
        ? kept.first
        : est(start.coord, o.coordOf(firstId), kept.first);
    const last = end.id === base.id ? kept.last : est(o.coordOf(lastId), end.coord, kept.last);
    const { pickups: _old, depotVisits: _oldVisits, ...rest } = v;
    void _old;
    void _oldVisits;
    // 창고마다 도착 시각을 따질 수 있게: 앞 곳에서 오는 운전 시간 (출발 창고는 0)
    const depotVisits: DepotVisit[] = visits.map((d, i) => ({ id: d.id, driveMin: i === 0 ? 0 : estimateLeg(visits[i - 1].coord, d.coord).durationMin }));
    return {
      ...rest,
      legs: [first, ...v.legs.slice(1, n), last],
      depot: brief(start),
      end: brief(end),
      depotBase: kept,
      depotVisits,
      ...(pickups.length ? { pickups: pickups.map(brief) } : {}),
    } as V;
  });
}

/** 이 운행이 들를 창고 (들르는 순서). 첫 곳이 출발 창고. 들를 창고가 없으면 기준 창고 하나 */
function visitsOf(
  v: { stops: { stopId: string }[]; depotPick?: string },
  o: { depots: DepotAt[]; coordOf: (stopId: string) => LatLng | null | undefined; needOf?: (stopId: string) => string[] },
  base: DepotAt,
): DepotAt[] {
  const ids = new Set(v.stops.flatMap((s) => o.needOf?.(s.stopId) ?? []));
  const need = o.depots.filter((d) => ids.has(d.id));
  const pick = v.depotPick ? o.depots.find((d) => d.id === v.depotPick) : undefined;
  const firstAt = v.stops.length ? o.coordOf(v.stops[0].stopId) : null;
  if (pick) return [pick, ...bestOrder(need.filter((d) => d.id !== pick.id), firstAt, pick.coord)];
  if (!need.length) return [base];
  return bestOrder(need, firstAt, null);
}

/** 창고들을 다 지나 첫 곳(to)까지 가장 짧은 순서. from 이 있으면 거기서 시작. 5곳 넘으면 가까운 순으로 어림 */
export function bestOrder(list: DepotAt[], to: LatLng | null | undefined, from: LatLng | null): DepotAt[] {
  if (list.length <= 1) return list.slice();
  const cost = (order: DepotAt[]) => {
    let m = 0;
    let at = from;
    for (const d of order) {
      if (at) m += distanceM(at, d.coord);
      at = d.coord;
    }
    return to && at ? m + distanceM(at, to) : m;
  };
  if (list.length > 5) {
    const rest = list.slice();
    const out: DepotAt[] = [];
    // 첫 곳에서 거꾸로: 첫 곳에 가장 가까운 창고가 마지막
    let at = to ?? list[0].coord;
    while (rest.length) {
      rest.sort((a, b) => distanceM(at, a.coord) - distanceM(at, b.coord));
      const d = rest.shift()!;
      out.unshift(d);
      at = d.coord;
    }
    return out;
  }
  let best = list.slice();
  let bestM = cost(best);
  const perm = (done: DepotAt[], left: DepotAt[]) => {
    if (!left.length) {
      const m = cost(done);
      if (m < bestM - 1e-6) {
        best = done;
        bestM = m;
      }
      return;
    }
    for (let i = 0; i < left.length; i++) perm([...done, left[i]], [...left.slice(0, i), ...left.slice(i + 1)]);
  };
  perm([], list);
  return best;
}

/** 운행이 들르는 창고 (순서대로, 첫 곳 = 출발 창고). driveMin = 앞 창고에서 오는 운전 시간 */
export type DepotVisit = { id: string; driveMin: number };

/** 창고 상차 시간으로 본 이 운행: 더 기다리는 시간과 알림 (wait = 열기 전 · 점심, closed = 마감 지나 도착) */
export type DepotNote = { id: string; name: string; kind: "wait" | "closed"; at: number; min: number; until: number };
/** 운행 카드에 적는 창고 시각: 출발 창고는 떠나는 시각, 들르는 창고는 도착 시각 */
export type DepotStep = { id: string; name: string; min: number };

const inRange = (t: number, r: MinRange) => t >= r.from && t < r.to;

/**
 * depart(출발 창고를 떠나는 시각)에 맞춰 창고마다 상차 시간을 본다.
 * 출발 창고: depart 전 상차 시간(load) 동안 싣는다 → 그 시작이 열기 전 · 점심이면 그만큼 늦게 떠난다.
 * 들르는 창고: 도착이 열기 전 · 점심이면 기다리고, 마감 뒤면 closed. 기다린 시간 합(wait)은 첫 구간에 더한다.
 */
export function depotTimes(
  depart: number,
  visits: DepotVisit[] | undefined,
  depots: Depot[],
  defaultLoad: number,
): { wait: number; startWait: number; notes: DepotNote[]; steps: DepotStep[] } {
  const notes: DepotNote[] = [];
  const steps: DepotStep[] = [];
  let wait = 0;
  let startWait = 0;
  let t = depart;
  (visits ?? []).forEach((v, i) => {
    const d = depots.find((x) => x.id === v.id);
    if (!d) return;
    const load = d.loadMin ?? defaultLoad;
    // 상차 시작 시각: 출발 창고는 depart - load, 들르는 창고는 도착 시각
    let at = i === 0 ? depart - load : t + v.driveMin;
    let w = 0;
    if (d.hours && at < d.hours.from) w = d.hours.from - at;
    if (d.lunch && inRange(at + w, d.lunch)) w = d.lunch.to - at;
    if (i > 0) steps.push({ id: d.id, name: d.name, min: at });
    if (w > 0) notes.push({ id: d.id, name: d.name, kind: "wait", at, min: w, until: at + w });
    at += w;
    wait += w;
    if (i === 0) startWait = w;
    if (d.hours && at >= d.hours.to) notes.push({ id: d.id, name: d.name, kind: "closed", at, min: at - d.hours.to, until: d.hours.to });
    if (i === 0) steps.push({ id: d.id, name: d.name, min: depart + w });
    t = i === 0 ? depart + w : at + load;
  });
  return { wait, startWait, notes, steps };
}

/** 여러 곳을 차례로 지나는 한 구간 (직선 어림을 더함) + 싣는 시간. 좌표를 모르는 곳이 있으면 fallback 에 싣는 시간만 더한다 */
function chainLeg(points: (LatLng | null | undefined)[], extraMin: number, fallback: Leg): Leg {
  if (points.some((p) => !p)) return { distanceM: fallback.distanceM, durationMin: fallback.durationMin + extraMin };
  let distanceM = 0;
  let durationMin = extraMin;
  for (let i = 1; i < points.length; i++) {
    const l = estimateLeg(points[i - 1]!, points[i]!);
    distanceM += l.distanceM;
    durationMin += l.durationMin;
  }
  return { distanceM, durationMin };
}
