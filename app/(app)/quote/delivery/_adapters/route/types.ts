import type { LatLng, Leg } from "../../_lib/types";

// 길찾기 서비스의 공통 모양.

export type RouteResult = {
  /** 점 n 개면 구간 n-1 개 */
  legs: Leg[];
  /** 지도에 그릴 선 [lng, lat] */
  path: [number, number][];
};

export interface RouteProvider {
  name: string;
  /** 실제 도로·교통을 반영하는지 */
  live: boolean;
  /** points: 창고, 배송지 …, 창고 */
  route(points: LatLng[]): Promise<RouteResult>;
}

/** 실제 이동 시간표를 만들 때 쓰는 점 */
export type TravelTarget = { id: string; lat: number; lng: number };
export type TravelCost = { sec: number; m: number };

/** 두 곳 사이 실제 이동 시간 (배차 계획에서 노선 묶기·순서 정하기에 쓴다) */
export interface TravelProvider {
  name: string;
  /** 한 곳 → 한 곳. 못 찾으면 null */
  oneToOne(from: LatLng, to: LatLng): Promise<TravelCost | null>;
  /** 한 곳 → 여러 곳 (출발지에서 반경 MANY_RADIUS_M 안만). 못 찾은 곳은 빠진다 */
  oneToMany(from: LatLng, targets: TravelTarget[]): Promise<Map<string, TravelCost>>;
  /** 있으면 여러 곳 사이 거리·시간표를 한 번에 (TMAP 매트릭스). [출발 id, 도착 id, 초, 도로 거리 m] */
  matrix?(points: TravelTarget[]): Promise<{ pairs: [string, string, number, number][]; failed: number }>;
}

/** 카카오 다중 목적지 길찾기의 최대 반경 (10km 넘게 주면 오류) */
export const MANY_RADIUS_M = 10000;
/** 다중 목적지 한 번에 보내는 목적지 수 */
export const MANY_CHUNK = 30;
