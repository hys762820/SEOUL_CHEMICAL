// 걸린 말 칸(matched_terms)에 적는 설명 글자(2026-12-08, 70단계). 화면·서버 어디서나 쓰는 순수 값(DB·요청 없음). 규칙은 body-read.ts.

/** 본문을 읽었는데 우리 품목이 없음(화면 숨김과 함께 적는다) */
export const BODY_NONE_LABEL = "본문 확인: 품목 없음";
/** 이름·CAS 없이 HS 코드로만 걸림(화면 관련 품목 "확인 필요") */
export const HS6_ONLY_LABEL = "HS 6자리만 일치";
/** 걸린 말 "본문에 urea 언급" */
export const bodyMentionLabel = (term: string) => `본문에 ${term} 언급`;

/** 걸린 말 중 본문에서 찾은 말("본문에 urea 언급" → "urea") */
export function bodyMentions(terms: readonly string[] | null | undefined): string[] {
  return (terms ?? []).map((t) => t.match(/^본문에 (.+) 언급$/)?.[1]).filter((t): t is string => Boolean(t));
}

/** HS 6자리만 걸린 줄인지 */
export function isHs6Only(terms: readonly string[] | null | undefined): boolean {
  return (terms ?? []).includes(HS6_ONLY_LABEL);
}
