// F. 식품첨가물공전(식품의약품안전처 식품안전나라 I0950 "식품첨가물의 기준 및 규격") 어댑터의 인터페이스(2026-12-08, 60단계).
// 받는 칸만 쓴다. 주소에 키가 들어가므로 오류·기록에는 키를 *** 로 가린다.

/** 공전 한 줄(시험 항목 하나) */
export type FoodSpecRow = {
  productName: string; // PC_KOR_NM 첨가물 이름(한국어)
  productCode: string; // PRDLST_CD
  testItem: string; // T_KOR_NM 시험 항목(예: 납, 함량)
  subItem: string; // FNPRT_ITM_NM 세부 항목(없으면 빈 글자)
  spec: string; // SPEC_VAL_SUMUP 기준값 글자(예: "4.0 mg/kg 이하")
  max: string; // MXMM_VAL
  min: string; // MIMM_VAL
  unit: string; // UNIT_NM
  validFrom: string; // VALD_BEGN_DT(YYYYMMDD)
  validTo: string; // VALD_END_DT(YYYYMMDD, 99991231 = 끝 없음)
  updatedAt: string; // LAST_UPDT_DTM(있으면)
};

/** 한 번 받은 결과: 줄들과 부른 수 */
export type FoodSpecFetch = { rows: FoodSpecRow[]; total: number; calls: number };

export interface FoodAdditiveAdapter {
  readonly source: "sample" | "real";
  /** 전체(1,000건씩, 2026-12 기준 6,895줄 = 7번) */
  fetchAll(): Promise<FoodSpecFetch>;
  /** 이 날(YYYYMMDD) 이후 바뀐 줄(LAST_UPDT_DTM). 식품안전나라는 호출일 기준 7일 안만 받아 준다 */
  fetchUpdatedSince(yyyymmdd: string): Promise<FoodSpecFetch>;
}
