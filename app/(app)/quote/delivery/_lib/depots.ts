// 출발지(창고). 출발지가 여러 곳이라 운행마다 어디서 싣는지 고른다 (2026-12-08).
// 목록은 운영 관리 → 창고 (표 quote_delivery_depots, depot-db.ts). 날짜마다 배차 계획 설정 줄에서
// 1번째 · 2번째(· 3번째) 출발지와 정직원 복귀 장소를 고른다 (날짜 작업 settings.depotIds · homeId).
// 좌표는 저장하지 않고 쓸 때 주소로 찾는다 (카카오 약관). 목록이 비면 코드의 기본 창고(DEPOT).

import { estimateLeg } from "./dispatch";
import { DEPOT } from "./regions";
import type { LatLng, Leg } from "./types";

export type Depot = { id: string; name: string; address: string; isDefault: boolean };
/** 좌표까지 찾은 출발지 */
export type DepotAt = Depot & { coord: LatLng };

/** 목록이 비었을 때 쓰는 기본 창고 */
export const BUILTIN_DEPOT: DepotAt = { id: "builtin", name: DEPOT.name, address: DEPOT.address, isDefault: true, coord: DEPOT.coord };

/** 운행 n번째(1부터)의 출발지 id. 그 번째를 안 골랐으면 앞 번째, 그것도 없으면 기본 */
export function depotIdFor(tripNo: number, depotIds: string[] | undefined, fallback: string): string {
  const list = depotIds ?? [];
  for (let i = Math.min(tripNo, list.length) - 1; i >= 0; i--) if (list[i]) return list[i];
  return fallback;
}

/** id → 좌표까지 찾은 출발지 (없으면 기본) */
export function depotAt(id: string | undefined, list: DepotAt[]): DepotAt {
  return list.find((d) => d.id === id) ?? list.find((d) => d.isDefault) ?? list[0] ?? BUILTIN_DEPOT;
}

/**
 * 운행마다 출발지 · 다음 곳을 붙이고 첫 구간(출발지 → 첫 곳) · 마지막 구간(마지막 곳 → 다음 운행 출발지 또는 복귀 장소)을 맞춘다.
 * 경로는 기준 출발지(base, 보통 1번째 출발지)로 받으므로, 기준과 다른 곳이면 그 구간만 직선 어림(estimateLeg)으로 바꾼다.
 * 다시 기준으로 돌리면 받아 둔 구간(depotBase)을 쓴다. 같은 기사의 운행은 운행 번호 순서로 이어진다.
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
}>(
  list: V[],
  o: {
    depots: DepotAt[];
    depotIds?: string[];
    homeId?: string;
    coordOf: (stopId: string) => LatLng | null | undefined;
  },
): V[] {
  const base = depotAt(o.depotIds?.[0], o.depots);
  const startOf = (v: V) => depotAt(v.depotPick ?? depotIdFor(v.tripNo ?? 1, o.depotIds, base.id), o.depots);
  const home = depotAt(o.homeId || base.id, o.depots);
  const brief = (d: DepotAt) => ({ id: d.id, name: d.name, address: d.address });
  return list.map((v) => {
    if (!v.stops.length || v.legs.length !== v.stops.length + 1) return v;
    const start = startOf(v);
    const next = list
      .filter((x) => x.truckId && x.truckId === v.truckId && (x.tripNo ?? 1) > (v.tripNo ?? 1))
      .sort((a, b) => (a.tripNo ?? 1) - (b.tripNo ?? 1))[0];
    const end = next ? startOf(next) : home;
    const firstId = v.stops[0].stopId;
    const lastId = v.stops[v.stops.length - 1].stopId;
    const key = `${firstId}|${lastId}`;
    const n = v.stops.length;
    const kept = v.depotBase?.key === key ? v.depotBase : { key, first: v.legs[0], last: v.legs[n] };
    const est = (a: LatLng | null | undefined, b: LatLng | null | undefined, fallback: Leg) => (a && b ? estimateLeg(a, b) : fallback);
    const first = start.id === base.id ? kept.first : est(start.coord, o.coordOf(firstId), kept.first);
    const last = end.id === base.id ? kept.last : est(o.coordOf(lastId), end.coord, kept.last);
    return { ...v, legs: [first, ...v.legs.slice(1, n), last], depot: brief(start), end: brief(end), depotBase: kept };
  });
}
