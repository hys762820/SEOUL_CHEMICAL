// 배차 계획용 이동 시간표. 카카오로 받은 실제 이동 시간(초)을 두 좌표 사이 '거리'로 쓴다.
//
// 노선 묶기·방문 순서 계산(dispatch.ts, optimize.ts)은 "두 곳 사이 거리" 함수 하나로 비교한다.
// 그 함수를 직선 거리(m) 대신 실제 이동 시간(초)으로 바꾸면, 산·강을 돌아가야 하는 곳은 멀게,
// 큰길로 이어진 곳은 가깝게 보고 묶는다.
// 받지 못한 쌍(10km 넘게 떨어진 배송지끼리 등)은 직선 거리로 어림한 시간으로 채운다.
// 시간표는 저장하지 않는다 (카카오 약관). 화면 메모리에만 둔다.

import { estimateLeg } from "./dispatch";
import { DEPOT } from "./regions";
import type { LatLng } from "./types";

/** 직선 거리 어림을 실제 도로 시간에 가깝게 늘리는 배수 (plan.ts 의 DRIVE_MARGIN 과 같다) */
const ESTIMATE_MARGIN = 1.5;

export type TravelTable = {
  /** "출발id>도착id" → 초 */
  sec: Map<string, number>;
  service: string;
};

const coordKey = (p: LatLng) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

/** 직선 거리로 어림한 이동 시간(초) */
export function estimateSec(a: LatLng, b: LatLng): number {
  return estimateLeg(a, b).durationMin * 60 * ESTIMATE_MARGIN;
}

/**
 * 좌표 두 개 → 이동 시간(초). 시간표에 있으면 실제 시간, 없으면 직선 어림.
 * points: 시간표의 id 와 좌표 (창고는 "depot")
 */
export function travelSecFn(table: TravelTable | null, points: { id: string; coord: LatLng }[]): (a: LatLng, b: LatLng) => number {
  const idOf = new Map<string, string>([[coordKey(DEPOT.coord), "depot"]]);
  for (const p of points) if (!idOf.has(coordKey(p.coord))) idOf.set(coordKey(p.coord), p.id);
  return (a, b) => {
    const ka = coordKey(a);
    const kb = coordKey(b);
    if (ka === kb) return 0;
    const ia = idOf.get(ka);
    const ib = idOf.get(kb);
    const hit = table && ia && ib ? (table.sec.get(`${ia}>${ib}`) ?? table.sec.get(`${ib}>${ia}`)) : undefined;
    return hit ?? estimateSec(a, b);
  };
}
