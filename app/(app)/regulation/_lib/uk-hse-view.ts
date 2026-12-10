// 영국 HSE 화학물질 목록 갱신 화면 글자(99단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const UK_HSE_SOURCE: string = "uk-hse";
export const UK_HSE_SITE_KO = "영국 HSE 화학물질 목록(hse.gov.uk)";
/** 실행 기록 출처(failure-streak.ts 의 해외 접두어 + uk-hse). 3일 연속 실패면 화면 팝업·메일 */
export const UK_HSE_RUN_SOURCE = "regulation-overseas-uk-hse";
/** 출처 줄: HSE 저작권 화면의 권장 문구(preferred acknowledgement) 그대로 + 한 일. 로고는 쓰지 않는다(HSE 로고 재사용 금지) */
export const UK_HSE_SOURCE_LINE =
  "영국 HSE 화학물질 목록: Contains public sector information published by the Health and Safety Executive and licensed under the Open Government Licence. 목록 화면의 날짜·글을 옮기고 한국어로 정리했습니다. 목록 파일(엑셀)은 원문 화면에서 받으세요.";
export const UK_HSE_OGL_URL = "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";
export const UK_HSE_COPYRIGHT_URL = "https://www.hse.gov.uk/help/copyright.htm";
/** 품목 이름이 없는 줄의 관련 품목 칸(58단계 "화학 전반"과 다른 글자라 숨기지 않는다) */
export const UK_HSE_ALL_CHEM = "화학물질 전반";
export const UK_HSE_LABEL = { baseline: "기준 등록" } as const;
/** 참고 줄(카드·메일·"새 문서"에 넣지 않음, 목록에는 보임): 기준 등록 줄만(담당자 결정, uk-leg·uk-govuk 와 비교해 빼지 않음) */
export const ukHseIsReference = (matchedTerms?: readonly string[] | null) => Boolean(matchedTerms?.includes(UK_HSE_LABEL.baseline));
export const UK_HSE_KIND = "영국 화학물질 목록 갱신";
/** 꼬리말 날짜만 바뀌고 본문 글은 그대로일 때 상세에 적는 말 */
export const UK_HSE_DATE_ONLY = "화면 수정일만 바뀜, 바뀐 내용은 원문에서 확인";
