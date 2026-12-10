// 호주·뉴질랜드 식품기준청(FSANZ) 화면 글자(102단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const FSANZ_SOURCE: string = "au-fsanz";
export const FSANZ_SITE_KO = "호주·뉴질랜드 식품기준청(FSANZ)";
/** 실행 기록 출처(failure-streak.ts 의 해외 접두어 + au-fsanz). 3일 연속 실패면 화면 팝업·메일 */
export const FSANZ_RUN_SOURCE = "regulation-overseas-au-fsanz";
/** 출처 줄: FSANZ 저작권 화면이 정한 표기 그대로(CC BY 4.0). 로고·보증처럼 보이는 문구는 쓰지 않는다 */
export const FSANZ_SOURCE_LINE = "© Food Standards Australia New Zealand. 신청·제안 번호, 제목, 단계, 날짜, 의견 마감일만 옮기고 한국어로 정리했습니다.";
export const FSANZ_COPYRIGHT_URL = "https://www.foodstandards.gov.au/legal-policies/copyright";
export const FSANZ_CC_URL = "https://creativecommons.org/licenses/by/4.0/";
export const FSANZ_LABEL = { baseline: "기준 등록" } as const;
/** 단계 → 종류 글자(한국어) */
export const FSANZ_KIND = {
  openA: "호주·뉴질랜드 식품기준 신청 공개",
  openP: "호주·뉴질랜드 식품기준 제안 공개",
  consult: "호주·뉴질랜드 식품기준 의견 수렴",
  approval: "호주·뉴질랜드 식품기준 승인",
  gazette: "호주·뉴질랜드 식품기준 관보 게재",
} as const;
/** 참고 줄(카드·메일·"새 문서"에 넣지 않음, 목록에는 보임): 기준 등록 줄만 */
export const fsanzIsReference = (matchedTerms?: readonly string[] | null) => Boolean(matchedTerms?.includes(FSANZ_LABEL.baseline));
/** 상세 "의견 마감: YYYY-MM-DD" 줄에 오늘 기준 "(마감 지남)"을 붙인다(91단계 후생성과 같은 방식, 저장한 글은 그대로) */
export function fsanzSummaryText(summary: string, today: string): string {
  return summary.replace(/^의견 마감: (\d{4}-\d{2}-\d{2})$/m, (line, d: string) => (d < today ? `${line} (마감 지남)` : line));
}
