// 오늘 경유 평균가. 운송비(연료비) 어림에 쓴다.

export type FuelPrice = {
  /** 경유 1리터 값(원) */
  dieselWon: number;
  /** 가격 기준일 YYYY-MM-DD */
  date: string;
  /** 전일 대비 (원). 모르면 null */
  diffWon: number | null;
  /** 화면에 적을 출처 */
  source: string;
  /** false 면 샘플 값 (실제 가격 아님) */
  live: boolean;
};

export interface FuelProvider {
  name: string;
  dieselPrice(): Promise<FuelPrice>;
}
