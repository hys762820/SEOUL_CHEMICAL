// 기사 연락처·차량 정보 (기사 관리 화면에서 넣는 값)를 배차에 쓰는 곳.
// - 차 높이·길이·총중량 → TMAP 화물차 경로 (비면 톤수 기본값)
// - 휴대폰·위치 동의가 없으면 배차 계획·승인 때 알려 준다

import type { Driver, DriverDetails } from "./fleet";

export type TruckSize = { heightCm?: number; lengthCm?: number; totalKg?: number };

export const VEHICLE_TYPES = ["카고", "윙바디", "탑차", "기타"] as const;

/** 기사님(시즌 고정, 월 정산) / 용달(필요할 때 연락해서 부름, 회당 운임) */
export const EMPLOYMENT_LABEL: Record<NonNullable<DriverDetails["employment"]>, string> = { direct: "기사님", contract: "용달" };

/**
 * 화면에 보이는 기사 이름: "김도훈 기사님" · "한윤수 (용달)". 구분 미정은 기사님으로 본다.
 * 이름이 "기사 1"처럼 이미 '기사'로 끝나면 '기사님'을 붙이지 않는다
 */
export const driverLabel = (d: Pick<Driver, "name" | "employment">) =>
  d.employment === "contract" ? `${d.name} (${EMPLOYMENT_LABEL.contract})` : /기사(님)?(\s*\d+)?$/.test(d.name.trim()) ? d.name : `${d.name} ${EMPLOYMENT_LABEL.direct}`;

/** 기사 차 크기 (적어 둔 것만) */
export function truckSizeOf(d: Pick<Driver, "heightCm" | "lengthCm" | "totalKg"> | undefined): TruckSize | undefined {
  if (!d || (d.heightCm == null && d.lengthCm == null && d.totalKg == null)) return undefined;
  return { heightCm: d.heightCm, lengthCm: d.lengthCm, totalKg: d.totalKg };
}

/**
 * 아직 기사가 정해지지 않은 노선의 차 크기: 오늘 나오는 기사 중 이 톤수(이상) 차의 가장 큰 값.
 * 노선 길을 먼저 받고 기사를 나중에 정하므로, 누가 가도 지나갈 수 있는 길이 되게 크게 잡는다.
 */
export function largestTruckFor(drivers: Driver[], capacityKg: number): TruckSize | undefined {
  const pool = drivers.filter((d) => d.active && d.capacityKg >= capacityKg);
  const max = (k: keyof TruckSize) => {
    const vals = pool.map((d) => d[k]).filter((v): v is number => v != null);
    return vals.length ? Math.max(...vals) : undefined;
  };
  return truckSizeOf({ heightCm: max("heightCm"), lengthCm: max("lengthCm"), totalKg: max("totalKg") });
}

/** 배차 계획·승인 때 보여 줄 빠진 정보 */
export function driverWarnings(d: Driver): string[] {
  const out: string[] = [];
  if (!d.phone?.trim()) out.push("휴대폰 없음");
  if (!d.locationConsentOn) out.push("위치 동의 없음");
  return out;
}

/** 숫자만 남긴 휴대폰 (전화 걸기 링크용) */
export const telOf = (phone?: string) => (phone ?? "").replace(/[^\d+]/g, "");

/** 010-1234-5678 모양으로 (숫자가 아니면 그대로) */
export function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (/^01\d{8,9}$/.test(d)) return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  return raw.trim();
}

/** 차 크기 한 줄 (예: "윙바디 · 높이 3.6m · 길이 8.2m") */
export function vehicleLine(d: Driver | undefined): string {
  if (!d) return "";
  const parts = [d.vehicleType, d.heightCm != null ? `높이 ${(d.heightCm / 100).toFixed(1)}m` : "", d.lengthCm != null ? `길이 ${(d.lengthCm / 100).toFixed(1)}m` : ""];
  return parts.filter(Boolean).join(" · ");
}
