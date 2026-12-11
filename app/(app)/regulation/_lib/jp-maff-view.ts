// 일본 농림수산성 비료 고시·통지 화면 글자(90단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const MAFF_SOURCE: string = "jp-maff";
export const MAFF_SITE_KO = "일본 농림수산성 비료 고시(maff.go.jp)";
/** 출처 줄(PDL1.0 준거: 출처 기재 + 가공 표시, 2026-12-10) */
export const MAFF_SOURCE_LINE = "出典: 農林水産省ウェブサイト(maff.go.jp). 제목·번호·날짜·링크를 옮기고 한국어 번역을 붙였습니다(가공).";
/** 바뀐 내용이 PDF 안에만 있을 때 상세 한 줄 */
export const MAFF_PDF_NOTE = "바뀐 내용은 원문에서 확인";
