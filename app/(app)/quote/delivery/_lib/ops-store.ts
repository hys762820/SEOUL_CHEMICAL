// 운영 관리 값 저장. 지금은 이 브라우저(localStorage)에 저장한다 (다른 배차 설정과 같음).
// Supabase 로 옮기면 이 파일의 load/save 만 바꾸면 된다. 키 값·고객 정보는 저장하지 않는다.

import { EMPTY_MAINTAINER, type BillingSetting, type HealthSnapshot, type Maintainer, type ServiceId } from "./billing";
import type { ParallelDay } from "./parallel";

const KEYS = {
  maintainer: "seoul-chemical:delivery-ops-maintainer:v1",
  billing: "seoul-chemical:delivery-ops-billing:v1",
  health: "seoul-chemical:delivery-ops-health:v1",
  parallel: "seoul-chemical:delivery-ops-parallel:v1",
};

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event("delivery-ops-changed"));
  } catch {
    // 저장 공간이 꽉 차도 화면은 계속 쓴다
  }
}

export const loadMaintainer = () => ({ ...EMPTY_MAINTAINER, ...load<Partial<Maintainer>>(KEYS.maintainer, {}) });
export const saveMaintainer = (m: Maintainer) => save(KEYS.maintainer, m);

export const loadBilling = () => load<Partial<Record<ServiceId, BillingSetting>>>(KEYS.billing, {});
export const saveBilling = (b: Partial<Record<ServiceId, BillingSetting>>) => save(KEYS.billing, b);

export const loadHealth = () => load<HealthSnapshot | null>(KEYS.health, null);
export const saveHealth = (h: HealthSnapshot) => save(KEYS.health, h);

export const loadParallel = () => load<ParallelDay[]>(KEYS.parallel, []);
export const saveParallel = (d: ParallelDay[]) => save(KEYS.parallel, d);

export const maintainerSet = (m: Maintainer) => !!m.name.trim() && !!(m.phone.trim() || m.email.trim());
