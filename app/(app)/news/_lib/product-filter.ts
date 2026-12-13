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

// ───────── 품목 고르기(여러 개, 2026-12-12 뉴스 10). 고른 이름 목록이 비었으면 전체 품목(거르지 않음) ─────────

/** 고른 품목 중 하나라도 맞는 기사인지: 저장된 품목 이름이 맞거나 제목에 품목 이름이 있음 */
export function matchesProducts(a: NewsArticle, names: string[], filters: ProductFilter[]): boolean {
  if (names.length === 0) return true;
  return names.some((n) => a.product === n || a.category === n) || hasProductWord(a, filters.filter((p) => names.includes(p.name)).flatMap((p) => p.words));
}

const squash = (text: string) => text.toLowerCase().replace(/[\s.]/g, "");

/** 고르기 창의 찾기 칸: 이름이나 HS 코드에 들어간 글자로 줄인다(띄어쓰기·대소문자·HS 의 점 무시). 비었으면 전부 */
export function findProducts(text: string, filters: ProductFilter[]): ProductFilter[] {
  const query = squash(text);
  return query ? filters.filter((p) => squash(p.name).includes(query) || p.hs.some((h) => squash(h).includes(query))) : filters;
}

/** 체크한 이름들 → 저장할 값. 모두 체크했으면 빈 목록(전체 품목), 아니면 목록 순서대로 */
export function toSelection(checked: string[], filters: ProductFilter[]): string[] {
  const names = filters.map((p) => p.name).filter((n) => checked.includes(n));
  return names.length === filters.length ? [] : names;
}

/** 단추 글자: "전체 품목" / "요소" / "요소" + "외 2" (좁은 칸에서 이름만 줄고 "외 2"는 남게 나눠 준다) */
export function productsLabel(names: string[]): { name: string; more: string } {
  return { name: names[0] ?? "전체 품목", more: names.length > 1 ? `외 ${names.length - 1}` : "" };
}
