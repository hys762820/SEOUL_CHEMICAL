// 일본 후생노동성 "직장 화학물질 대책" 화면 글자(91단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const MHLW_SOURCE: string = "jp-mhlw";
export const MHLW_SITE_KO = "일본 후생노동성 직장 화학물질 대책(mhlw.go.jp)";
/** 출처 줄(PDL1.0 준거: 출처 기재 + 가공 표시, 2026-12-10) */
export const MHLW_SOURCE_LINE = "出典: 厚生労働省ホームページ(mhlw.go.jp). 제목·날짜·링크를 옮기고 한국어 번역을 붙였습니다(가공).";
/** 품목 이름이 없는 줄의 관련 품목 칸 */
export const MHLW_ALL_CHEM = "화학물질 전반";
export const MHLW_LABEL = { baseline: "기준 등록" } as const;

/** 상세 "의견 마감: YYYY-MM-DD" 줄에 오늘 기준 "(마감 지남)"을 붙인다(저장한 글은 그대로, 보일 때 계산) */
export function mhlwSummaryText(summary: string, today: string): string {
  return summary.replace(/^의견 마감: (\d{4}-\d{2}-\d{2})$/m, (line, d: string) => (d < today ? `${line} (마감 지남)` : line));
}
