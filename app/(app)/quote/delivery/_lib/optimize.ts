// 한 권역 안의 배송지를 차량으로 묶는 계산.
//
// 목표: 1) 차량 수를 줄이고 2) 그다음 총 이동 거리(창고 출발 → … → 창고 복귀 합)를 줄인다.
// 조건: 한 대 5톤 이하, 한 대 최대 방문 수 이하, (정하면) 한 대 안 아파트끼리 최대 직선 거리 이하 (근교끼리 묶기).
//
// 두 가지로 처음 배차를 만들고, 각각을 고친 뒤 더 나은 쪽을 쓴다.
//   A. 먼 곳부터: 창고에서 가장 먼 곳으로 한 대를 시작하고 가까운 곳을 채운다.
//   B. 절약법(Clarke-Wright): 두 곳을 따로 다녀오는 것보다 한 번에 도는 게 많이 줄어드는 쌍부터 합친다.
//      두 곳 사이 거리에 주는 무게를 바꿔 여러 번 해 본다.
// 고치기 (더 나아지지 않을 때까지 반복):
//   - 차 줄이기: 가장 적게 실은 차의 배송지를 다른 차들에 나눠 실을 수 있으면 그 차를 없앤다.
//   - 옮기기: 배송지 하나를 다른 차로 옮겨서 총 거리가 줄면 옮긴다.
//   - 바꾸기: 두 차의 배송지를 하나씩 맞바꿔서 총 거리가 줄면 바꾼다.
// '거리'는 함수로 받는다. 기본은 좌표 사이 직선 거리이고, 배차 계획에서는 TMAP 으로 미리 받은
// 실제 이동 시간표(travel.ts)를 쓴다. 계산 중에 길찾기 API 를 수백 번 부르지 않기 위해서다.

import { distanceM, spanM } from "./geo";
import type { LatLng } from "./types";

export type Piece = { stopId: string; kg: number; coord: LatLng };
export type Route = Piece[];

export type Limits = {
  maxKg: number;
  maxStops: number;
  /** 한 노선 안 아파트끼리 최대 거리(m). 없으면 제한 없음 (루티의 "근교 ○km 묶기") */
  maxSpanM?: number;
  /** 근교 묶기에 쓰는 거리(m). 기본 직선, 배차 계획에서는 도로 거리 */
  spanDist?: (a: LatLng, b: LatLng) => number;
};

type Dist = (a: LatLng, b: LatLng) => number;

/** 방문 순서와 총 거리. 같은 배송지 묶음은 다시 계산하지 않는다. */
export class TourCache {
  private cache = new Map<string, { order: Piece[]; length: number }>();
  constructor(
    private depot: LatLng,
    private dist: Dist,
    private orderFn: <T extends { coord: LatLng }>(depot: LatLng, items: T[], dist: Dist) => T[],
  ) {}

  get(route: Route): { order: Piece[]; length: number } {
    if (route.length === 0) return { order: [], length: 0 };
    const key = route.map((p) => p.stopId).sort().join("|");
    const hit = this.cache.get(key);
    if (hit) return hit;
    const order = this.orderFn(this.depot, route, this.dist);
    let length = this.dist(this.depot, order[0].coord);
    for (let i = 1; i < order.length; i++) length += this.dist(order[i - 1].coord, order[i].coord);
    length += this.dist(order[order.length - 1].coord, this.depot);
    const v = { order, length };
    this.cache.set(key, v);
    return v;
  }

  total(routes: Route[]): number {
    return routes.reduce((s, r) => s + this.get(r).length, 0);
  }
}

const load = (r: Route) => r.reduce((s, p) => s + p.kg, 0);
const nearEnough = (r: Route, lim: Limits) => lim.maxSpanM == null || spanM(r.map((p) => p.coord), lim.spanDist) <= lim.maxSpanM;
const fits = (r: Route, lim: Limits) => r.length <= lim.maxStops && load(r) <= lim.maxKg + 1e-6 && nearEnough(r, lim);

/** A. 먼 곳부터 채우기 */
export function farthestFirst(depot: LatLng, pieces: Piece[], lim: Limits, dist: Dist): Route[] {
  const rest = pieces.slice();
  const routes: Route[] = [];
  while (rest.length) {
    rest.sort((a, b) => dist(depot, b.coord) - dist(depot, a.coord));
    const group: Route = [rest.shift()!];
    let kg = group[0].kg;
    while (group.length < lim.maxStops) {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < rest.length; i++) {
        if (kg + rest[i].kg > lim.maxKg) continue;
        if (lim.maxSpanM != null && group.some((g) => (lim.spanDist ?? distanceM)(g.coord, rest[i].coord) > lim.maxSpanM!)) continue;
        const d = Math.min(...group.map((g) => dist(g.coord, rest[i].coord)));
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best < 0) break;
      const [p] = rest.splice(best, 1);
      group.push(p);
      kg += p.kg;
    }
    routes.push(group);
  }
  return routes;
}

/** B. 절약법 (Clarke-Wright) */
/** lambda: 두 곳 사이 거리에 주는 무게. 1이 기본, 다르게 주면 다른 묶음이 나와 더 나은 답을 찾을 때가 있다. */
export function savings(depot: LatLng, pieces: Piece[], lim: Limits, dist: Dist, lambda = 1): Route[] {
  const n = pieces.length;
  const routes: (Route | null)[] = pieces.map((p) => [p]);
  const routeOf = pieces.map((_, i) => i);
  const idx = new Map(pieces.map((p, i) => [p, i]));
  const pairs: { i: number; j: number; s: number }[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const s = dist(depot, pieces[i].coord) + dist(depot, pieces[j].coord) - lambda * dist(pieces[i].coord, pieces[j].coord);
      if (s > 0) pairs.push({ i, j, s });
    }
  }
  pairs.sort((a, b) => b.s - a.s);
  for (const { i, j } of pairs) {
    const ri = routeOf[i];
    const rj = routeOf[j];
    if (ri === rj) continue;
    let a = routes[ri]!;
    let b = routes[rj]!;
    if (a.length + b.length > lim.maxStops || load(a) + load(b) > lim.maxKg) continue;
    if (!nearEnough([...a, ...b], lim)) continue;
    // i 와 j 가 각 경로의 끝에 있어야 이어 붙일 수 있다.
    const pi = pieces[i];
    const pj = pieces[j];
    const iEnd = a[0] === pi || a[a.length - 1] === pi;
    const jEnd = b[0] === pj || b[b.length - 1] === pj;
    if (!iEnd || !jEnd) continue;
    if (a[a.length - 1] !== pi) a = a.slice().reverse();
    if (b[0] !== pj) b = b.slice().reverse();
    const merged = [...a, ...b];
    routes[ri] = merged;
    routes[rj] = null;
    for (const p of merged) routeOf[idx.get(p)!] = ri;
  }
  return routes.filter((r): r is Route => !!r);
}

/** 고치기: 차 줄이기 → 옮기기 → 바꾸기를 더 나아지지 않을 때까지 */
export function improve(routesIn: Route[], lim: Limits, tours: TourCache, maxRounds = 30): Route[] {
  let routes = routesIn.map((r) => r.slice());
  for (let round = 0; round < maxRounds; round++) {
    let changed = false;

    // 1) 차 줄이기: 적게 실은 차부터, 그 차의 배송지를 모두 다른 차에 넣을 수 있으면 없앤다.
    routes.sort((a, b) => load(a) - load(b));
    for (let k = 0; k < routes.length && routes.length > 1; k++) {
      const victim = routes[k];
      const others = routes.filter((_, i) => i !== k).map((r) => r.slice());
      let ok = true;
      // 무거운 것부터 넣는다.
      for (const p of victim.slice().sort((a, b) => b.kg - a.kg)) {
        let best = -1;
        let bestInc = Infinity;
        for (let t = 0; t < others.length; t++) {
          const cand = [...others[t], p];
          if (!fits(cand, lim)) continue;
          const inc = tours.get(cand).length - tours.get(others[t]).length;
          if (inc < bestInc) {
            bestInc = inc;
            best = t;
          }
        }
        if (best < 0) {
          ok = false;
          break;
        }
        others[best].push(p);
      }
      if (ok) {
        routes = others;
        changed = true;
        break;
      }
    }
    if (changed) continue;

    // 2) 옮기기
    outer: for (let a = 0; a < routes.length; a++) {
      for (let i = 0; i < routes[a].length; i++) {
        const p = routes[a][i];
        const from = routes[a].filter((_, x) => x !== i);
        const before = tours.get(routes[a]).length;
        for (let b = 0; b < routes.length; b++) {
          if (b === a) continue;
          const to = [...routes[b], p];
          if (!fits(to, lim)) continue;
          const gain = before + tours.get(routes[b]).length - (tours.get(from).length + tours.get(to).length);
          if (gain > 1) {
            routes[a] = from;
            routes[b] = to;
            routes = routes.filter((r) => r.length > 0);
            changed = true;
            break outer;
          }
        }
      }
    }
    if (changed) continue;

    // 3) 바꾸기
    outer2: for (let a = 0; a < routes.length; a++) {
      for (let b = a + 1; b < routes.length; b++) {
        const base = tours.get(routes[a]).length + tours.get(routes[b]).length;
        for (let i = 0; i < routes[a].length; i++) {
          for (let j = 0; j < routes[b].length; j++) {
            const na = routes[a].slice();
            const nb = routes[b].slice();
            [na[i], nb[j]] = [nb[j], na[i]];
            if (!fits(na, lim) || !fits(nb, lim)) continue;
            if (base - (tours.get(na).length + tours.get(nb).length) > 1) {
              routes[a] = na;
              routes[b] = nb;
              changed = true;
              break outer2;
            }
          }
        }
      }
    }
    if (!changed) break;
  }
  return routes;
}

export type Solution = { routes: Route[]; length: number; method: string };

/** 차량 수가 적은 쪽, 같으면 총 거리가 짧은 쪽 */
export function better(a: Solution, b: Solution): Solution {
  if (a.routes.length !== b.routes.length) return a.routes.length < b.routes.length ? a : b;
  return a.length <= b.length ? a : b;
}

export function solveRegion(depot: LatLng, pieces: Piece[], lim: Limits, tours: TourCache, dist: Dist): Solution {
  const starts: [string, Route[]][] = [
    ["먼 곳부터", farthestFirst(depot, pieces, lim, dist)],
    ...[1, 0.6, 0.8, 1.2, 1.5, 2].map((l): [string, Route[]] => [`절약법 ${l}`, savings(depot, pieces, lim, dist, l)]),
  ];
  let best: Solution | null = null;
  for (const [method, routes] of starts) {
    const fixed = improve(routes, lim, tours);
    const sol = { routes: fixed, length: tours.total(fixed), method };
    best = best ? better(best, sol) : sol;
  }
  return best!;
}
