// 배차 결과를 손으로 고치기: 방문 순서 바꾸기, 아파트를 다른 노선으로 옮기기.
// 다시 배차하지 않고 그 노선만 바꾼다 (전화로 맞춘 다른 노선이 흔들리지 않게).
// 바뀐 노선은 길(구간 시간·거리)을 다시 받아야 하므로 바뀐 노선 id 를 돌려준다.

import { distanceM } from "./geo";
import type { LatLng, PlannedVehicle } from "./types";

type Trip = PlannedVehicle & { edited?: boolean };

const recount = <T extends Trip>(v: T): T => ({ ...v, loadKg: v.stops.reduce((s, x) => s + x.pieceKg, 0), edited: true });

/** 노선 v 의 i 번째 곳을 위(-1)·아래(+1)로 한 칸 옮긴다. 끝이면 그대로 */
export function moveInTrip<T extends Trip>(trips: T[], tripId: string, i: number, dir: -1 | 1): { trips: T[]; changed: string[] } {
  const v = trips.find((t) => t.id === tripId);
  const j = i + dir;
  if (!v || i < 0 || j < 0 || i >= v.stops.length || j >= v.stops.length) return { trips, changed: [] };
  const stops = v.stops.slice();
  [stops[i], stops[j]] = [stops[j], stops[i]];
  return { trips: trips.map((t) => (t.id === tripId ? recount({ ...t, stops }) : t)), changed: [tripId] };
}

/**
 * 창고 출발 → … → 창고 복귀 직선 거리가 가장 덜 늘어나는 자리에 넣는다.
 * coords: 노선의 방문 순서대로 좌표
 */
export function bestInsertIndex(depot: LatLng, coords: LatLng[], p: LatLng): number {
  const pts = [depot, ...coords, depot];
  let best = coords.length;
  let bestInc = Infinity;
  for (let k = 0; k < pts.length - 1; k++) {
    const inc = distanceM(pts[k], p) + distanceM(p, pts[k + 1]) - distanceM(pts[k], pts[k + 1]);
    if (inc < bestInc) {
      bestInc = inc;
      best = k;
    }
  }
  return best;
}

/**
 * 노선 from 의 i 번째 곳을 노선 to 로 옮긴다. to 안에서는 거리가 가장 덜 늘어나는 자리에 넣는다.
 * from 이 비면 그 노선은 없앤다. capacityKg 를 넘는지는 부르는 쪽에서 묻는다 (overKg 로 알려 줌).
 */
export function moveToTrip<T extends Trip>(
  trips: T[],
  fromId: string,
  i: number,
  toId: string,
  coordOf: (stopId: string) => LatLng,
  depot: LatLng,
): { trips: T[]; changed: string[]; removed: string[]; overKg: number } {
  const from = trips.find((t) => t.id === fromId);
  const to = trips.find((t) => t.id === toId);
  if (!from || !to || fromId === toId || i < 0 || i >= from.stops.length) return { trips, changed: [], removed: [], overKg: 0 };
  const piece = from.stops[i];
  const at = bestInsertIndex(depot, to.stops.map((s) => coordOf(s.stopId)), coordOf(piece.stopId));
  const toStops = [...to.stops.slice(0, at), piece, ...to.stops.slice(at)];
  const fromStops = from.stops.filter((_, x) => x !== i);
  const newTo = recount({ ...to, stops: toStops });
  const overKg = Math.max(0, newTo.loadKg - (to.capacityKg ?? 5000));
  const removed = fromStops.length === 0 ? [fromId] : [];
  const next = trips
    .map((t) => (t.id === toId ? newTo : t.id === fromId ? recount({ ...t, stops: fromStops }) : t))
    .filter((t) => !removed.includes(t.id));
  return { trips: next, changed: [toId, ...(removed.length ? [] : [fromId])], removed, overKg };
}

/**
 * 노선을 다른 기사에게 준다. 그 기사의 마지막 노선 다음 번호가 된다 (복귀·상차 뒤 출발).
 * 길은 그대로라 다시 받지 않는다. 차 톤수를 넘는지는 overKg 로 알려 준다.
 */
export function reassignTrip<T extends Trip>(
  trips: T[],
  tripId: string,
  driver: { id: string; name: string; capacityKg: number },
): { trips: T[]; overKg: number } {
  const v = trips.find((t) => t.id === tripId);
  if (!v || v.truckId === driver.id) return { trips, overKg: 0 };
  const tripNo = Math.max(0, ...trips.filter((t) => t.truckId === driver.id).map((t) => t.tripNo ?? 0)) + 1;
  const moved = {
    ...v,
    id: `${driver.name} · ${tripNo}노선`,
    truckId: driver.id,
    driverName: driver.name,
    capacityKg: driver.capacityKg,
    type: `${Number((driver.capacityKg / 1000).toFixed(1))}톤`,
    tripNo,
    edited: true,
  };
  return { trips: trips.map((t) => (t.id === tripId ? moved : t)), overKg: Math.max(0, v.loadKg - driver.capacityKg) };
}

/** 대기 목록의 아파트를 노선에 넣는다 (거리가 가장 덜 늘어나는 자리). */
export function addToTrip<T extends Trip>(
  trips: T[],
  tripId: string,
  piece: { stopId: string; pieceKg: number },
  coordOf: (stopId: string) => LatLng,
  depot: LatLng,
): { trips: T[]; changed: string[]; overKg: number } {
  const v = trips.find((t) => t.id === tripId);
  if (!v || v.stops.some((s) => s.stopId === piece.stopId)) return { trips, changed: [], overKg: 0 };
  const at = bestInsertIndex(depot, v.stops.map((s) => coordOf(s.stopId)), coordOf(piece.stopId));
  const nv = recount({ ...v, stops: [...v.stops.slice(0, at), piece, ...v.stops.slice(at)] });
  return { trips: trips.map((t) => (t.id === tripId ? nv : t)), changed: [tripId], overKg: Math.max(0, nv.loadKg - (v.capacityKg ?? 5000)) };
}
