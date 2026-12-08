import { estimateRoute } from "./estimate";
import { tmapTravel } from "./tmap";
import type { RouteProvider, TravelProvider } from "./types";

// 길찾기는 TMAP(TMAP_APP_KEY, 화물차 경로) 하나만 쓴다. 키가 없거나 실패하면 직선 거리로 어림한다.
// (카카오모빌리티 길찾기는 회사 용도면 제휴 계약이 필요해 뺐다.)

/** TMAP 키 (있으면 노선 경로는 화물차 기준, 이동 시간표는 TMAP 매트릭스) */
export function getTmapKey(): string | null {
  return process.env.TMAP_APP_KEY?.trim() || null;
}

/** TMAP 키가 없을 때 노선 경로: 직선 거리 어림 */
export function getRouteProvider(): RouteProvider {
  return estimateRoute;
}

/** 배차 계획에서 쓰는 실제 이동 시간. TMAP 키가 없으면 null (직선 거리로 어림) */
export function getTravelProvider(): TravelProvider | null {
  const tmap = getTmapKey();
  return tmap ? tmapTravel(tmap) : null;
}

export { estimateRoute };
export { MANY_CHUNK, MANY_RADIUS_M } from "./types";
export type { RouteProvider, RouteResult, TravelProvider } from "./types";
