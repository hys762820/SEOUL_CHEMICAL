import { estimateRoute } from "./estimate";
import { kakaoRoute } from "./kakao";
import { kakaoTravel } from "./kakao-travel";
import { tmapTravel } from "./tmap";
import type { RouteProvider, TravelProvider } from "./types";

// 우선순위: TMAP(TMAP_APP_KEY, 화물차 경로) → 카카오모빌리티(KAKAO_ROUTE_ENABLED=false 면 안 씀, 회사 용도는 제휴 계약 필요) → 직선 거리 추정.

/** TMAP 키 (있으면 노선 경로는 화물차 기준, 이동 시간표는 TMAP 매트릭스) */
export function getTmapKey(): string | null {
  return process.env.TMAP_APP_KEY?.trim() || null;
}

/** 카카오 노선 경로 (TMAP 키가 없을 때) */
export function getRouteProvider(): RouteProvider {
  const key = process.env.KAKAO_REST_KEY?.trim();
  if (key && process.env.KAKAO_ROUTE_ENABLED !== "false") return kakaoRoute(key);
  return estimateRoute;
}

/** 배차 계획에서 쓰는 실제 이동 시간. 길찾기를 쓰지 않으면 null (직선 거리로 어림) */
export function getTravelProvider(): TravelProvider | null {
  const tmap = getTmapKey();
  if (tmap) return tmapTravel(tmap);
  const key = process.env.KAKAO_REST_KEY?.trim();
  if (key && process.env.KAKAO_ROUTE_ENABLED !== "false") return kakaoTravel(key);
  return null;
}

export { estimateRoute };
export { MANY_CHUNK, MANY_RADIUS_M } from "./types";
export type { RouteProvider, RouteResult, TravelProvider } from "./types";
