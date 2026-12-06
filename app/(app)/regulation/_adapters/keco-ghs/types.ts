// D. 한국환경공단_유독물GHS 정보 조회 서비스(공공데이터포털 15149423) 어댑터의 인터페이스.
// CAS 로 환경부 고시 GHS 분류(신호어·그림문자·M계수·유해성 분류)를 받는다.

import type { RawResponse } from "../data-go-kr/common";

export type GhsHazard = {
  item: string; // 유해성분류항목명 (hrmflnClsfArtclNm), 예: "피부 부식성/자극성"
  hCode: string; // 유해위험코드 (hrmDngrCd), 예: "H314"
  grade: string; // 분류등급 (clsfGrd), 예: "1A"
};

export type GhsSubstance = {
  substanceId: string; // 물질ID (sbstnId)
  casNo: string;
  nameKor: string; // API 국문명. 화면에는 쓰지 않는다(우리 품목 이름을 쓴다)
  nameEng: string;
  signalWord: string; // 신호어 (sfsgwd): "위험" | "경고" | ""
  mFactor: string; // M계수 (mfctrCn). 없으면 "" ("-" 는 빈 글자로 바꾼다)
  pictograms: string[]; // 그림문자 코드 (pctgrmCd, ^ 로 나뉨), 예: ["GHS05", "GHS07"]
  hazards: GhsHazard[]; // 유해성 분류 (hrmflnList)
};

export type GhsLookup = {
  found: boolean; // 그 CAS 의 물질이 있는지 (분류가 없어도 물질은 있을 수 있다)
  substances: GhsSubstance[];
  raw: RawResponse[]; // 응답 원본 (샘플이면 빈 배열)
};

export interface KecoGhsAdapter {
  readonly source: "sample" | "real";
  lookupByCas(cas: string): Promise<GhsLookup>;
}
