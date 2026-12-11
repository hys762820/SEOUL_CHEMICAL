// 일본 NITE-CHRIP 화면 글자(92단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const NITE_SOURCE: string = "jp-nite";
export const NITE_SITE_KO = "일본 NITE-CHRIP 업데이트 이력";
/** 출처 줄(이용조건: 출처 기재 + 가공 표시, CAS 재배포 금지 → CAS 는 표시하지 않음) */
export const NITE_SOURCE_LINE =
  "出典: NITE化学物質総合情報提供システム(NITE-CHRIP). 회차 날짜·법 이름·추가/삭제를 옮기고 한국어로 정리했습니다(가공). CAS 번호는 표시하지 않습니다.";
export const NITE_LABEL = { baseline: "기준 등록" } as const;
