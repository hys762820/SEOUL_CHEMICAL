// 배차 계획용 도로 거리표. TMAP 경로 매트릭스로 받은 두 곳 사이 실제 도로 거리(m)를 쓴다.
//
// 배차는 미리 짜므로 '지금' 교통으로 받은 시간은 쓰지 않는다. 노선 묶기·방문 순서는 도로 거리로 정하고,
// 걸리는 시간은 도로 거리를 평균 속도로 나눠 어림한다 (dispatch.ts roadMinutes).
// 배차 결과의 경로·도착 예정은 따로 TMAP 화물차 경로(출발 예정 시각 기준)로 받는다.
// 표에 없는 쌍은 직선 거리 × 1.35 로 어림한다.
// 거리표는 저장하지 않는다 (TMAP 약관). 화면 메모리에만 둔다.

import { estimateLeg, roadMinutes } from "./dispatch";
import { DEPOT } from "./regions";
import type { LatLng } from "./types";

/** 직선 거리 어림을 실제 도로 시간에 가깝게 늘리는 배수 (plan.ts 의 DRIVE_MARGIN 과 같다) */
const ESTIMATE_MARGIN = 1.5;

export type TravelTable = {
  /** "출발id>도착id" → 초 (받은 시점의 교통. 비교용으로만 둔다) */
  sec: Map<string, number>;
  /** "출발id>도착id" → 도로 거리(m) */
  m?: Map<string, number>;
  service: string;
};

const coordKey = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** 직선 거리로 어림한 이동 시간(초) */
export function estimateSec(a: LatLng, b: LatLng): number {
  return estimateLeg(a, b).durationMin * 60 * ESTIMATE_MARGIN;
}

function lookup(map: Map<string, number> | undefined, points: { id: string; coord: LatLng }[]) {
  const idOf = new Map<string, string>([[coordKey(DEPOT.coord), "depot"]]);
  for (const p of points) if (!idOf.has(coordKey(p.coord))) idOf.set(coordKey(p.coord), p.id);
  return (a: LatLng, b: LatLng): number | undefined | 0 => {
    const ka = coordKey(a);
    const kb = coordKey(b);
    if (ka === kb) return 0;
    const ia = idOf.get(ka);
    const ib = idOf.get(kb);
    return map && ia && ib ? (map.get(`${ia}>${ib}`) ?? map.get(`${ib}>${ia}`)) : undefined;
  };
}

/**
 * 좌표 두 개 → 이동 시간(초). 시간표에 있으면 받은 시간, 없으면 직선 어림.
 * points: 시간표의 id 와 좌표 (창고는 "depot")
 */
export function travelSecFn(table: TravelTable | null, points: { id: string; coord: LatLng }[]): (a: LatLng, b: LatLng) => number {
  const get = lookup(table?.sec, points);
  return (a, b) => get(a, b) ?? estimateSec(a, b);
}

/** 좌표 두 개 → 도로 거리(m). 표에 있으면 실제 도로 거리, 없으면 직선 × 1.35 */
export function roadMFn(table: TravelTable | null, points: { id: string; coord: LatLng }[]): (a: LatLng, b: LatLng) => number {
  const get = lookup(table?.m, points);
  return (a, b) => {
    const hit = get(a, b);
    return hit != null && (hit > 0 || coordKey(a) === coordKey(b)) ? hit : estimateLeg(a, b).distanceM;
  };
}

/** 도로 거리로 어림한 이동 시간(초). 교통 상황과 상관없다 */
export function roadSecFn(roadM: (a: LatLng, b: LatLng) => number): (a: LatLng, b: LatLng) => number {
  return (a, b) => roadMinutes(roadM(a, b)) * 60;
}
