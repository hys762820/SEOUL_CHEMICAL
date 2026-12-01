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

/** 국문명 찾기 결과 한 줄. */
export type MsdsNameHit = { nameKo: string; cas: string };

export interface KoshaMsdsAdapter {
  readonly source: "sample" | "real";
  lookupByCas(cas: string): Promise<MsdsLookup>;
  /**
   * 국문명으로 찾기(목록 getChemList001, searchCnd=0 국문명 — 공식 명세 "검색구분(국문명 : 0, CAS No :1, …)", 2026-12-01 실제 응답 확인).
   * 이름이 들어간 것을 모두 준다(예: 황산 226건). 앞 300건(100건씩 3쪽)까지만 받는다. CAS가 없는 줄은 뺀다.
   */
  searchByKoreanName(name: string): Promise<MsdsNameHit[]>;
}
