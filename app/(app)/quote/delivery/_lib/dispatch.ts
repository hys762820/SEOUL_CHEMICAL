// 배차 계산. 외부 API 없이 좌표만으로 한다.
//
// 1. 권역별로 나눈다. 다른 권역끼리는 한 차에 싣지 않는다.
// 2. 5톤이 넘는 아파트는 5톤씩 나눠 따로 차를 잡고, 남은 양만 다른 아파트와 묶는다.
// 3. 권역 안에서 차량 수가 가장 적고, 같으면 총 거리가 가장 짧게 묶는다 (optimize.ts).
// 4. 차마다 방문 순서를 정한다. 창고 출발 → … → 창고 복귀의 총 거리가 가장 짧은 순서 (방문 6곳이면 720가지를 다 본다).
// 5. 실은 양이 4.5톤을 넘으면 5톤 차, 아니면 4.5톤 차.

import { distanceM } from "./geo";
import { farthestFirst, solveRegion, TourCache } from "./optimize";
import { lateBy, type TimeWindow } from "./time-window";
import type { LatLng, Leg, PlannedVehicle, Stop, VehicleType } from "./types";

export const TRUCK_MAX_KG = 5000;
export const SMALL_TRUCK_MAX_KG = 4500;
export const DEFAULT_MAX_STOPS = 6;
export const DEFAULT_UNLOAD_MIN = 30;

export function vehicleTypeFor(loadKg: number): VehicleType {
  return loadKg > SMALL_TRUCK_MAX_KG ? "5톤" : "4.5톤";
}

export { distanceM } from "./geo";

/** 한 노선 안 아파트끼리 최대 직선 거리 기본값 (km). 루티의 "근교 3~15km 묶기"에 맞춘 값 (2차 미팅 녹취) */
export const DEFAULT_MAX_SPAN_KM = 15;

/**
 * 길찾기 API 없이 이동을 추정한다. 도로는 직선보다 약 1.35배 길고,
 * 가까운 시내는 시속 30km, 먼 거리는 고속도로를 타서 시속 60km 로 본다.
 */
export function estimateLeg(a: LatLng, b: LatLng): Leg {
  const road = distanceM(a, b) * 1.35;
  return { distanceM: Math.round(road), durationMin: Math.round(roadMinutes(road)) };
}

/** 도로 거리(m) → 걸리는 시간(분). 교통 상황과 상관없는 평균 속도: 10km 미만 시속 30km, 30km 미만 45km, 그 이상 60km */
export function roadMinutes(roadM: number): number {
  const km = roadM / 1000;
  const speed = km < 10 ? 30 : km < 30 ? 45 : 60;
  return (km / speed) * 60;
}

type Piece = { stopId: string; kg: number; coord: LatLng };

/** 방문 순서: 창고 → … → 창고 총 거리가 가장 짧은 순서. 7곳까지는 모든 순서를 본다. */
export function orderStops<T extends { coord: LatLng }>(depot: LatLng, items: T[], dist: (a: LatLng, b: LatLng) => number = distanceM): T[] {
  if (items.length <= 1) return items.slice();
  const tour = (order: T[]) => {
    let sum = dist(depot, order[0].coord);
    for (let i = 1; i < order.length; i++) sum += dist(order[i - 1].coord, order[i].coord);
    return sum + dist(order[order.length - 1].coord, depot);
  };
  if (items.length <= 7) {
    let best = items.slice();
    let bestLen = tour(best);
    const permute = (arr: T[], k: number) => {
      if (k === arr.length) {
        const len = tour(arr);
        if (len < bestLen - 1e-6) {
          bestLen = len;
          best = arr.slice();
        }
        return;
      }
      for (let i = k; i < arr.length; i++) {
        [arr[k], arr[i]] = [arr[i], arr[k]];
        permute(arr, k + 1);
        [arr[k], arr[i]] = [arr[i], arr[k]];
      }
    };
    permute(items.slice(), 0);
    // 순환 경로라 앞뒤를 뒤집어도 거리가 (거의) 같다. 뒤집은 쪽이 더 짧으면 뒤집고, 같으면 가까운 곳부터 들르는 쪽을 고른다.
    const rev = best.slice().reverse();
    const tb = tour(best);
    const tr = tour(rev);
    if (tr < tb - 1e-6 || (Math.abs(tr - tb) <= 1e-6 && dist(depot, best[0].coord) > dist(depot, best[best.length - 1].coord))) best = rev;
    return best;
  }
  // 많으면 가까운 곳 먼저 + 2-opt
  const rest = items.slice();
  const order: T[] = [];
  let cur = depot;
  while (rest.length) {
    rest.sort((a, b) => dist(cur, a.coord) - dist(cur, b.coord));
    const next = rest.shift()!;
    order.push(next);
    cur = next.coord;
  }
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const cand = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        if (tour(cand) < tour(order) - 1e-6) {
          order.splice(0, order.length, ...cand);
          improved = true;
        }
      }
    }
  }
  return order;
}

export type PlanOptions = {
  depot: LatLng;
  maxStops?: number;
  /** false 면 먼 곳부터 채우기만 한다 (빠른 미리보기용) */
  optimize?: boolean;
  /** 한 노선 최대 적재(kg). 기본 5톤. 4.5톤 차를 쓰게 하려면 4500 */
  maxKg?: number;
  /** 두 곳 사이 '거리'. 기본은 직선 거리(m). 실제 이동 시간(초)을 주면 그걸로 묶고 순서를 정한다 (travel.ts) */
  dist?: (a: LatLng, b: LatLng) => number;
  /** 한 노선 안 아파트끼리 최대 거리(km). 0 이나 없으면 거리 제한 없음 */
  maxSpanKm?: number;
  /** 근교 묶기에 쓰는 거리(m). 기본 직선, 도로 거리표가 있으면 도로 거리 */
  spanDist?: (a: LatLng, b: LatLng) => number;
};

export type PlanResult = {
  vehicles: PlannedVehicle[];
  /** 좌표나 권역이 없어 배차하지 못한 배송지 */
  skipped: string[];
  /** 총 이동 거리 (창고 출발·복귀 포함). 직선 거리(m), dist 를 주면 그 단위(실제 이동 시간이면 초) */
  totalLengthM: number;
};

export function planVehicles(stops: Stop[], opts: PlanOptions): PlanResult {
  const maxStops = opts.maxStops ?? DEFAULT_MAX_STOPS;
  const dist = opts.dist ?? distanceM;
  const vehicles: PlannedVehicle[] = [];
  const skipped: string[] = [];
  const byRegion = new Map<string, Piece[]>();
  let totalLength = 0;

  for (const s of stops) {
    if (!s.coord || !s.regionId || s.weightKg <= 0) {
      skipped.push(s.id);
      continue;
    }
    const pieces = byRegion.get(s.regionId) ?? [];
    let left = s.weightKg;
    // 5톤이 넘으면 5톤씩 따로 한 대
    while (left > TRUCK_MAX_KG) {
      vehicles.push({
        id: "",
        regionId: s.regionId,
        type: "5톤",
        loadKg: TRUCK_MAX_KG,
        stops: [{ stopId: s.id, pieceKg: TRUCK_MAX_KG }],
      });
      left -= TRUCK_MAX_KG;
      totalLength += dist(opts.depot, s.coord) + dist(s.coord, opts.depot);
    }
    if (left > 0) pieces.push({ stopId: s.id, kg: left, coord: s.coord });
    byRegion.set(s.regionId, pieces);
  }

  const tours = new TourCache(opts.depot, dist, orderStops);
  const lim = { maxKg: opts.maxKg ?? TRUCK_MAX_KG, maxStops, maxSpanM: opts.maxSpanKm ? opts.maxSpanKm * 1000 : undefined, spanDist: opts.spanDist };
  for (const [regionId, pieces] of byRegion) {
    const sol = opts.optimize === false
      ? { routes: farthestFirst(opts.depot, pieces, lim, dist), method: "먼 곳부터" }
      : solveRegion(opts.depot, pieces, lim, tours, dist);
    for (const route of sol.routes) {
      const { order, length } = tours.get(route);
      totalLength += length;
      const kg = route.reduce((s, p) => s + p.kg, 0);
      vehicles.push({
        id: "",
        regionId,
        type: vehicleTypeFor(kg),
        loadKg: kg,
        stops: order.map((p) => ({ stopId: p.stopId, pieceKg: p.kg })),
      });
    }
  }

  // 권역 순서, 그 안에서 큰 차 먼저로 번호를 붙인다.
  const regionOrder = [...byRegion.keys()];
  vehicles.sort(
    (a, b) =>
      regionOrder.indexOf(a.regionId) - regionOrder.indexOf(b.regionId) ||
      b.loadKg - a.loadKg,
  );
  vehicles.forEach((v, i) => (v.id = `${i + 1}호차`));
  return { vehicles, skipped, totalLengthM: Math.round(totalLength) };
}

/** "08:00" → 480 */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** 480 → "08:00". 하루를 넘으면 "+1 01:10" */
export function fromMinutes(total: number): string {
  const day = Math.floor(total / 1440);
  const t = ((Math.round(total) % 1440) + 1440) % 1440;
  const s = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  return day > 0 ? `+${day} ${s}` : s;
}

export type Timeline = {
  /** 각 배송지 하차 시작 시각(분). 약속 시간보다 일찍 오면 약속 시작 시각 */
  arrive: number[];
  /** 약속 시간 전에 도착해 기다린 시간(분) */
  wait: number[];
  /** 약속 시간보다 늦게 도착한 시간(분). 0 이면 맞음 */
  late: number[];
  /** 각 배송지 하차 끝 시각(분) */
  leave: number[];
  /** 창고 복귀 시각(분) */
  back: number;
  totalDistanceM: number;
  /** 마지막 배송지 → 창고 */
  returnLeg: Leg;
};

/**
 * 출발 시각, 구간 이동, 배송지별 하차 시간으로 도착 예정 시각을 계산한다.
 * 약속 시간대(windows)가 있으면 시작 시각 전에 도착한 곳은 기다렸다가 하차하고, 끝 시각보다 늦으면 late 에 적는다.
 */
export function timeline(departMin: number, legs: Leg[], unloadMins: number[], windows?: (TimeWindow | null | undefined)[]): Timeline {
  const arrive: number[] = [];
  const leave: number[] = [];
  const wait: number[] = [];
  const late: number[] = [];
  let t = departMin;
  for (let i = 0; i < unloadMins.length; i++) {
    t += legs[i]?.durationMin ?? 0;
    const w = windows?.[i];
    const waitMin = w?.from != null && t < w.from ? w.from - t : 0;
    t += waitMin;
    wait.push(waitMin);
    late.push(lateBy(t, w));
    arrive.push(t);
    t += unloadMins[i];
    leave.push(t);
  }
  const returnLeg = legs[unloadMins.length] ?? { distanceM: 0, durationMin: 0 };
  return {
    arrive,
    wait,
    late,
    leave,
    back: t + returnLeg.durationMin,
    totalDistanceM: legs.reduce((s, l) => s + l.distanceM, 0),
    returnLeg,
  };
}

/**
 * 약속 시간대가 있는 노선의 방문 순서를 다시 정한다.
 * 늦는 시간 합이 가장 적은 순서를 고르고, 같으면 기다리는 시간 + 이동 시간이 적은 순서. 7곳까지는 모든 순서를 본다.
 * 시간대가 하나도 없으면 원래 순서(최단 거리)를 그대로 쓴다.
 */
export function orderForWindows<T extends { coord: LatLng; window: TimeWindow | null; unloadMin: number }>(
  depot: LatLng,
  items: T[],
  departMin: number,
  legOf: (a: LatLng, b: LatLng) => number = (a, b) => estimateLeg(a, b).durationMin,
): T[] {
  if (items.length <= 1 || items.every((x) => !x.window || (x.window.from == null && x.window.to == null))) return items;
  const cost = (order: T[]) => {
    let t = departMin;
    let late = 0;
    let prev = depot;
    for (const x of order) {
      t += legOf(prev, x.coord);
      if (x.window?.from != null && t < x.window.from) t = x.window.from;
      if (x.window?.to != null && t > x.window.to) late += t - x.window.to;
      t += x.unloadMin;
      prev = x.coord;
    }
    t += legOf(prev, depot);
    return late * 10000 + (t - departMin);
  };
  if (items.length > 7) {
    // 많으면 마감이 이른 곳부터 (마감 없는 곳은 원래 순서대로 뒤에)
    return items.slice().sort((a, b) => (a.window?.to ?? Infinity) - (b.window?.to ?? Infinity));
  }
  let best = items.slice();
  let bestCost = cost(best);
  const permute = (arr: T[], k: number) => {
    if (k === arr.length) {
      const c = cost(arr);
      if (c < bestCost - 1e-6) {
        bestCost = c;
        best = arr.slice();
      }
      return;
    }
    for (let i = k; i < arr.length; i++) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      permute(arr, k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  };
  permute(items.slice(), 0);
  return best;
}
