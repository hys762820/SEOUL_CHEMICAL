// 대만 化學物質管理署 화면 글자(96단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const TW_CHA_SOURCE: string = "tw-cha";
export const TW_CHA_SITE_KO = "대만 화학물질관리서";
/** 출처 줄(CC BY 4.0, "使用時應註明出處", "僅得以原提供機關名義提供公眾使用" → 기관 이름을 그대로 적는다) */
export const TW_CHA_SOURCE_LINE =
  "出處: 環境部化學物質管理署(cha.gov.tw)·環境部主管法規共用系統(oaout.moenv.gov.tw), CC BY 4.0. 공고 날짜·제목·대상 물질·목록 내용을 옮기고 한국어 번역을 붙였습니다(가공).";
/** 품목 이름이 없는 지정·운영관리사항 개정 공고의 관련 품목 칸 */
export const TW_CHA_ALL_CHEM = "화학물질 전반";
/** sameCase: 같은 지정을 환경부 공고(oaout)로 이미 알렸으면 소식(lp-91·lp-492) 줄은 참고(메일 한 번) */
export const TW_CHA_LABEL = { baseline: "기준 등록", sameCase: "같은 건(환경부 공고)", allChem: TW_CHA_ALL_CHEM } as const;
export const TW_CHA_FOOD_RISK_PAGE = "https://www.cha.gov.tw/lp-338-1.html";
/** 품목 상세 '현재 적용 규제' 한 줄 */
export const TW_CHA_FOOD_RISK_LINE = "대만: 식품안전 우려 물질(식품첨가물 관리)";
