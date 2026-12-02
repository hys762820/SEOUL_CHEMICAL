// 오늘 예상 운송비(연료비): 노선 거리 ÷ 연비 × 오늘 경유가.
// 경유가: 오피넷(OPINET_API_KEY) → 없으면 담당자가 직접 넣은 값 → 그것도 없으면 샘플.
// 연비: 회사 기사별 연비를 받기 전까지 5톤 화물차 어림값(4.5km/L)을 기본으로 두고 화면에서 고친다.
// 설정은 이 브라우저(localStorage)에만 저장한다.

export const DEFAULT_KM_PER_L = 4.5;

export type FuelSettings = {
  /** km/L */
  kmPerL: number;
  /** 담당자가 직접 넣은 경유가(원/L). 있으면 오피넷 값보다 먼저 쓴다 */
  manualWon: number | null;
};

const KEY = "seoul-chemical:delivery-fuel:v1";

export function loadFuelSettings(): FuelSettings {
  const base: FuelSettings = { kmPerL: DEFAULT_KM_PER_L, manualWon: null };
  if (typeof window === "undefined") return base;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? { ...base, ...(JSON.parse(raw) as Partial<FuelSettings>) } : base;
  } catch {
    return base;
  }
}

export function saveFuelSettings(s: FuelSettings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 저장이 막혀 있으면 이번 화면에서만 유지된다.
  }
}

/** 노선 하나의 연료(L)와 연료비(원, 10원 단위 반올림) */
export function tripFuel(distanceM: number, kmPerL: number, wonPerL: number): { liters: number; won: number } {
  if (!(kmPerL > 0) || !(distanceM > 0) || !(wonPerL > 0)) return { liters: 0, won: 0 };
  const liters = distanceM / 1000 / kmPerL;
  return { liters, won: Math.round((liters * wonPerL) / 10) * 10 };
}
