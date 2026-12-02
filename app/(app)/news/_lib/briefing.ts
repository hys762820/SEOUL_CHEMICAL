// 이 파일은 주요 소식(뉴스 화면 맨 위)의 긴급·주의 기사 고르기 역할을 한다.
// 화면(news-overview.tsx)과 자동 테스트가 함께 쓴다. DB를 읽지 않는 순수한 계산만 있다.
//   1) 긴급·주의 기사 중에서 (일반 기사는 넣지 않음)
//   2) 제목에 회사 품목 이름이나 화학·원료·비료 같은 관련 말이 있는 것만 (회사 업무와 먼 기사 빼기)
//   3) 기고·칼럼 같은 의견 글은 빼고
//   4) 긴급 먼저, 같은 중요도는 최신순, 비슷한 기사는 하나만, 칸마다 4건까지
//   5) 긴급·주의 기사가 하나도 없으면 칸이 비지 않게, 회사 품목·화학 관련 최신 기사를 3건까지 대신 보여 준다 (pickBrief)
//      긴급·주의 기사가 4건보다 적으면 남은 자리를 관련 최신 기사로 채운다 (긴급·주의 기사가 먼저)
//   네이버 기사는 약관상 네이버가 준 순서를 바꾸지 않는다: 고르기만 하고 다시 줄 세우지 않는다(keepOrder).

import type { NewsArticle } from "./collect";
import { titleHas, withoutLookalikes } from "./importance";
import { BRIEFING_GOV_TRADE_WORDS, BRIEFING_OPINION_WORDS, BRIEFING_RELATED_WORDS } from "./keywords";
import { dedupeSimilar } from "./text";

/** 칸마다 보여 줄 꼭 볼 기사 수 */
export const BRIEF_LIMIT = 4;

/** 제목(해외는 번역 제목도)에 회사 품목이나 화학·원료 관련 말이 있는지 */
export function isRelated(a: NewsArticle, productWords: string[]): boolean {
  const titles = [a.title, a.titleKo ?? ""].map((t) => withoutLookalikes(t.toLowerCase()));
  // 정부 발표는 관세·반덤핑·수출 통제 같은 무역 조치 말도 관련 말로 본다 (예: "내년도 할당관세 추진")
  const words = a.source === "gov" ? [...productWords, ...BRIEFING_RELATED_WORDS, ...BRIEFING_GOV_TRADE_WORDS] : [...productWords, ...BRIEFING_RELATED_WORDS];
  // KOTRA 해외시장뉴스는 산업 동향 기사가 많아 "소재"(친환경 소재, 포장 소재 등)만으로는 회사 관련으로 보지 않는다.
  // (국내·해외 뉴스에서는 "전기차 소재 반덤핑"처럼 무역 기사에 쓰여 그대로 둔다)
  const used = a.source === "kotra" ? words.filter((w) => w !== "소재") : words;
  return used.some((w) => titles.some((t) => titleHas(t, w)));
}

/** 기고·칼럼 같은 의견 글인지 */
export function isOpinion(a: NewsArticle): boolean {
  return BRIEFING_OPINION_WORDS.some((w) => a.title.includes(w));
}

/**
 * 꼭 볼 기사: 긴급·주의 중 회사 품목·화학 관련이고 의견 글이 아닌 것.
 * 긴급 먼저, 같은 중요도는 최신순. 비슷한 기사는 하나만. 칸마다 4건까지.
 */
export function pickImportant(
  articles: NewsArticle[],
  productWords: string[],
  options: { keepOrder?: boolean } = {},
): NewsArticle[] {
  const rank = { 긴급: 0, 주의: 1, 일반: 2 } as const;
  const seen = new Set<string>();
  const unique = articles.filter((a) => (seen.has(a.url) ? false : (seen.add(a.url), true)));
  const picked = unique.filter((a) => a.importance !== "일반" && isRelated(a, productWords) && !isOpinion(a));
  // keepOrder 이면 받은 순서 그대로 (네이버), 아니면 긴급 먼저·최신순
  const ordered = options.keepOrder
    ? picked
    : picked.sort((a, b) => rank[a.importance] - rank[b.importance] || b.publishedAt.localeCompare(a.publishedAt));
  return dedupeSimilar(ordered).slice(0, BRIEF_LIMIT);
}


/** 긴급·주의 기사가 없을 때 대신 보여 줄 최신 관련 기사 수 */
export const BRIEF_FALLBACK_LIMIT = 3;

/**
 * 브리핑 한 칸에 보여 줄 기사.
 * 꼭 볼 기사(긴급·주의)가 있으면 그것을, 없으면 회사 품목·화학 관련 최신 기사(의견 글 제외)를 3건까지 돌려준다.
 * fallback 이 true 면 "대신 보여 주는 최신 기사"라는 뜻이다.
 */
export function pickBrief(
  articles: NewsArticle[],
  productWords: string[],
  options: { keepOrder?: boolean } = {},
): { items: NewsArticle[]; fallback: boolean } {
  const important = pickImportant(articles, productWords, options);
  const seen = new Set<string>(important.map((a) => a.url));
  const related = articles.filter(
    (a) => (seen.has(a.url) ? false : (seen.add(a.url), true)) && isRelated(a, productWords) && !isOpinion(a),
  );
  const ordered = options.keepOrder ? related : related.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (important.length === 0) return { items: dedupeSimilar(ordered).slice(0, BRIEF_FALLBACK_LIMIT), fallback: true };
  // 꼭 볼 기사가 4건보다 적으면 남은 자리를 관련 최신 기사로 채운다 (칸이 휑해 보이지 않게. 꼭 볼 기사가 먼저 온다)
  const filled = dedupeSimilar([...important, ...ordered]).slice(0, BRIEF_LIMIT);
  return { items: filled, fallback: false };
}
