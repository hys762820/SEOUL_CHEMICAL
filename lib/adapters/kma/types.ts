// 기상청(KMA) 예보 어댑터의 인터페이스.
// 화면과 판단 로직은 이 모양만 알고, 샘플 구현과 실제 구현(기상청 단기·중기예보·기상특보 API)은 서로 바꿔 끼울 수 있다.
import type { Cell, PwnItem } from "@/lib/weather/engine";

/** 날짜 한 줄: [표시용 'MM.DD', 요일, 일(日), 'YYYYMMDD'] */
export type ForecastDay = [label: string, weekday: string, date: number, ymd: string];

export type Grid = { nx: number; ny: number };
export const gridKey = (g: Grid) => `${g.nx},${g.ny}`;

/** 단기예보: 격자별 반나절 14칸 */
export type VilagePart = { issuedAt: string; day0: string; grids: Record<string, Cell[]>; failed: string[] };
/** 중기예보: 육상예보 구역(regId)별 원본 항목 */
export type MidPart = { tmFc: string; items: Record<string, Record<string, string | number | null>> };
/** 기상특보: getPwnCd(warningType=8) 원본 항목 */
export type WrnPart = { checkedAt: string; items: PwnItem[] };

export type FetchRequest = { grids: Grid[]; regIds: string[]; now: Date };

export interface ForecastAdapter {
  readonly source: "sample" | "kma";
  fetchVilage(req: FetchRequest): Promise<VilagePart>;
  fetchMid(req: FetchRequest): Promise<MidPart | null>;
  fetchWarnings(req: FetchRequest): Promise<WrnPart>;
}
