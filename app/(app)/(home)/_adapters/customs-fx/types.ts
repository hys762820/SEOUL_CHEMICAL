// 관세청 관세환율(UNI-PASS) 연결의 공통 정의.

/** 홈에 보여 줄 나라(순서 고정): 미국 · 중국 · 인도 · 베트남 */
export const FX_CURRENCIES = [
  { code: "USD", country: "미국" },
  { code: "CNY", country: "중국" },
  { code: "INR", country: "인도" },
  { code: "VND", country: "베트남" },
] as const;

export type FxCode = (typeof FX_CURRENCIES)[number]["code"];

/** 한 통화의 관세환율(원). 1 통화 단위당 원 */
export type FxRate = { code: FxCode; country: string; rate: number | null; prevRate: number | null };

export type FxResult = {
  /** 이번 주 적용 시작일(YYYY-MM-DD). 모르면 null */
  appliedFrom: string | null;
  rates: FxRate[];
  /** 인증키가 없어 샘플 값을 보여 주는지 */
  isSample: boolean;
};

/** 한 주의 수입 관세환율(적용 시작일 = 그 주 일요일) */
export type FxWeek = { appliedFrom: string; rates: Partial<Record<FxCode, number>> };

export interface CustomsFxAdapter {
  /** today: 서울 날짜 YYYY-MM-DD. 이번 주와 지난주(7일 전) 수입 관세환율 */
  getRates(today: string): Promise<FxResult>;
  /** 이번 주까지 최근 weeks 주의 수입 관세환율(오래된 주 → 이번 주). 못 받은 주는 빠진다. 팝업의 추이 그림에 쓴다 */
  getHistory(today: string, weeks: number): Promise<FxWeek[]>;
}
