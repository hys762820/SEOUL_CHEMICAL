// A. 한국환경공단_화학물질 정보 조회 어댑터의 인터페이스.
// 화학물질관리법 등의 물질 분류(유독·제한·금지·허가·사고대비 등), 함량 기준, 고시 정보.

import type { RawResponse } from "../data-go-kr/common";

/** 물질 분류 한 줄 (응답의 typeList 한 항목). */
export type KecoClassification = {
  typeName: string; // 물질분류유형명 (sbstnClsfTypeNm)
  uniqueNo: string; // 고유번호 (unqNo)
  content: string; // 함량정보 (contInfo)
  exception: string; // 예외정보 (excpInfo)
  noticeDate: string; // 고시일자 (ancmntYmd), 예: 20250807. 없으면 빈 글자
  noticeInfo: string; // 고시정보 (ancmntInfo)
};

export type KecoSubstance = {
  substanceId: string; // 물질ID (sbstnId)
  casNo: string;
  keNo: string; // 기존화학물질번호 (korexst)
  nameKor: string;
  nameEng: string;
  classifications: KecoClassification[];
};

export type KecoLookup = {
  found: boolean; // CAS가 정확히 같은 물질이 하나라도 있는지
  substances: KecoSubstance[];
  raw: RawResponse[]; // 응답 원본 (샘플이면 빈 배열)
};

/** 이름 찾기 결과 한 줄. */
export type KecoNameHit = { nameKo: string; nameKo2: string; nameEn: string; cas: string };

export interface KecoChemicalsAdapter {
  readonly source: "sample" | "real";
  lookupByCas(cas: string): Promise<KecoLookup>;
  /**
   * 영문명으로 찾기(searchGubun=1). 공식 명세의 검색 구분은 1 영문명 / 2 CAS / 3 고유번호뿐이라 한글명으로는 찾을 수 없다(2026-12-01 실제 응답 0건).
   * 대소문자에 따라 결과가 다르다("sulfuric acid" 39건, "Sulfuric acid" 96건). 앞 100건만 받는다.
   */
  searchByEnglishName(name: string): Promise<KecoNameHit[]>;
}
