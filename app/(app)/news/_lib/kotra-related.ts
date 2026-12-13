// KOTRA 소식 중 "화학 관련만"에 남기는 기사(2026-12-12 뉴스 9): 화면에서 '회사 품목' 또는 '화학 분야' 배지가 붙는 기사.
//   - 회사 품목: 제목에 회사 품목·관련 말이 있음(briefing.ts isRelated)
//   - 화학 분야: KOTRA 산업 분류가 화학

import { isRelated } from "./briefing";
import type { NewsArticle } from "./collect";

export function isKotraCompanyRelated(a: NewsArticle, productWords: string[]): boolean {
  return isRelated(a, productWords) || (a.industry?.includes("화학") ?? false);
}
