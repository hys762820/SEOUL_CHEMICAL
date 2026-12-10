// 이 파일은 무역 이슈 탭의 "품목" 거르기와 HS 코드 검색 역할을 한다. (2026-12-07 서울케미칼 미팅: 회사 품목·HS 코드로 걸러 보고 싶다)
// 화면(news-board.tsx)과 자동 테스트가 함께 쓴다. DB 를 읽지 않는 순수한 계산만 있다.

import type { NewsArticle } from "./collect";
import { titleHas } from "./importance";

/** 무역 이슈 "품목" 거르기에 쓰는 품목 하나 (2026-12-07 서울케미칼 미팅: 회사 품목·HS 코드로 걸러 보고 싶다) */
export type ProductFilter = { name: string; words: string[]; hs: string[] };

/** 제목(해외는 번역 제목 포함)에 품목 이름(한국어·영어) 중 하나가 있는지 */
export function hasProductWord(a: NewsArticle, words: string[]): boolean {
  // 영어 낱말은 앞이 다른 낱말에 붙지 않은 것만 (titleHas: "urea"가 "aurea"에 걸리지 않게), 한국어는 그대로 포함 여부
  const titles = [a.title, a.titleKo ?? ""].map((t) => t.toLowerCase());
  return words.some((w) => titles.some((t) => titleHas(t, w.toLowerCase())));
}

/** 검색어가 HS 코드(예: 2815, 2815.11, 281511)면 그 코드로 시작하는 품목들. 아니면 빈 목록 */
export function productsByHs(text: string, filters: ProductFilter[]): ProductFilter[] {
  const code = text.replace(/[\s.]/g, "");
  if (!/^\d{4,6}$/.test(code)) return [];
  return filters.filter((p) => p.hs.some((h) => h.replace(".", "").startsWith(code)));
}
