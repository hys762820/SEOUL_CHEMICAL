import type { LatLng } from "./types";

/** 두 좌표 사이 직선 거리 (m) */
export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * 묶음 안에서 가장 먼 두 곳 사이 거리 (m). 기본은 직선, dist 를 주면 그 거리(도로 거리 등). 한 곳 이하면 0.
 * 가는 길과 오는 길이 다르면 짧은 쪽으로 본다.
 */
export function spanM(coords: LatLng[], dist: (a: LatLng, b: LatLng) => number = distanceM): number {
  let max = 0;
  for (let i = 0; i < coords.length; i++)
    for (let j = i + 1; j < coords.length; j++) max = Math.max(max, Math.min(dist(coords[i], coords[j]), dist(coords[j], coords[i])));
  return max;
}
