// B. 안전보건공단_물질안전보건자료(MSDS) 어댑터의 인터페이스.
// 15번 "법적 규제현황"과 2번 "유해성·위험성" 항목을 가져온다.

import type { RawResponse } from "../data-go-kr/common";

/** MSDS 항목 한 줄. */
export type MsdsItem = {
  code: string; // 항목코드 (msdsItemCode), 예: O04
  upCode: string; // 상위항목코드 (upMsdsItemCode)
  level: number; // 레벨 1~3 (lev)
  name: string; // 항목명 (msdsItemNameKor), 예: 화학물질관리법에 의한 규제
  detail: string; // 상세내용 (itemDetail). 여러 값은 "|"로 이어져 온다. 없으면 빈 글자
};

export type MsdsChemical = {
  chemId: string; // 화학물질ID
  casNo: string;
  nameKor: string;
  unNo: string;
  keNo: string;
  enNo: string;
  lastDate: string; // 최종 갱신일
  regulations: MsdsItem[]; // 15. 법적 규제현황
  hazards: MsdsItem[]; // 2. 유해성·위험성
};

export type MsdsLookup = {
  found: boolean; // CAS가 정확히 같은 물질이 하나라도 있는지
  chemicals: MsdsChemical[];
  raw: RawResponse[]; // 응답 원본 (샘플이면 빈 배열)
};

export interface KoshaMsdsAdapter {
  readonly source: "sample" | "real";
  lookupByCas(cas: string): Promise<MsdsLookup>;
}
