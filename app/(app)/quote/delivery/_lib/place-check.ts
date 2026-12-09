// 도착 위치 확인 (2026-12-09): 기사님이 [도착]을 누른 순간 폰 위치를 한 번 받아 목적지 주소와 직선거리로 비교한다.
// 계속 따라다니지 않는다 (누를 때만). 좌표는 저장하지 않고 떨어진 거리만 남긴다.
// 기준 거리보다 멀면: 기사님 화면 알림 + 관리자 모드 화면 가운데 빨간 알림 ([확인]을 누를 때까지).
// 도착은 그대로 기록한다 (주소가 잘못 적힌 경우도 있어서 막지 않는다).
// 켜기/끄기는 기사님마다 (운영 관리 → 기사 관리 카드 '도착 위치 확인'), 기준 거리는 기사 관리 맨 위 (모두 같음).
// 위치를 읽는 조건: 그 기사님이 켜짐 + 위치 수집 동의한 날이 있음. 켜졌는데 동의가 없으면 기사 화면을 열 때 동의 확인 화면
// ([동의합니다] → 그날 날짜 기록 · [나중에] → 그날은 안 묻고 위치도 안 읽음). 동의서는 회사가 따로 받는다.

import { distanceM } from "./geo";
import type { LatLng } from "./types";

/** 기본 기준 거리 (km) */
export const PLACE_DEFAULT_KM = 1.5;
export const PLACE_MIN_KM = 0.3;
export const PLACE_MAX_KM = 10;

export type PlaceSetting = { km: number };
/** 기사님 한 분: check = [도착] 때 위치를 읽음, ask = 켜졌는데 아직 동의 안 함 (동의 확인 화면) */
export type PlaceState = { check: boolean; ask: boolean };
export const placeStateOf = (d: { arriveCheck?: boolean; locationConsentOn?: string | null } | null | undefined): PlaceState => ({
  check: !!d?.arriveCheck && !!d.locationConsentOn,
  ask: !!d?.arriveCheck && !d.locationConsentOn,
});
/** 관리자 모드 빨간 알림 한 줄 ([확인] 전까지) */
export type PlaceAlert = { id: number; at: number; token: string; seq: number; driver: string; apt: string; distM: number; limitM: number };
/** 기사 폰이 준 위치 (accuracy: 오차 반경 m) */
export type Here = { lat: number; lng: number; accuracy: number };

/** 기준 거리 입력 글 → km (0.3~10). 잘못되면 null */
export function parseKm(text: string): number | null {
  const t = String(text).replace(/\s|km/gi, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n >= PLACE_MIN_KM && n <= PLACE_MAX_KM ? n : null;
}

/** 폰이 준 값이 위치로 쓸 만한지 (아니면 null) */
export function cleanHere(v: unknown): Here | null {
  if (!v || typeof v !== "object") return null;
  const { lat, lng, accuracy } = v as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lng !== "number" || typeof accuracy !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(accuracy)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracy < 0) return null;
  return { lat, lng, accuracy };
}

/**
 * far: 기준보다 멂 (distM = 직선거리), ok: 기준 안, unknown: 판단 안 함
 * (위치를 못 받음 · 목적지 위치를 모름 · 폰 오차가 기준 거리보다 큼 → 엉뚱한 빨간 알림을 막는다)
 */
export function judgePlace(dest: LatLng | null, here: Here | null, limitM: number): { kind: "ok" | "unknown" } | { kind: "far"; distM: number } {
  if (!dest || !here || here.accuracy > limitM) return { kind: "unknown" };
  const distM = Math.round(distanceM(dest, { lat: here.lat, lng: here.lng }));
  return distM > limitM ? { kind: "far", distM } : { kind: "ok" };
}

/** '약 2.3km' / '약 800m' */
export function distText(m: number): string {
  return m >= 1000 ? `약 ${(m / 1000).toFixed(1)}km` : `약 ${Math.round(m / 10) * 10}m`;
}
