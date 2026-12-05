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
/**
 * 주요 소식은 최근 7일 기사에서만 고른다 (2026-12-03 팀 의견: 주요 소식이 많아지면?).
 * 30일에서 고르면 3주 전 긴급 기사가 어제 나온 중요 기사보다 앞에 와서, 기사가 쌓일수록 상자가 옛 기사로 굳는다.
 * 아래 탭들은 그대로 최근 30일.
 */
export const BRIEF_DAYS = 7;
/**
 * 주요 소식 칸마다 처음에 보이는 기사 수 (2026-12-04 회사 의견: 스크롤 없이 한 화면에 뉴스가 다 보이게).
 * 고르기는 그대로 하고(BRIEF_LIMIT), 3건을 넘는 기사는 "+N건 더 보기"로 펼친다.
 */
export const BRIEF_SHOWN = 3;
/** 칸마다 4건을 넘는 기사는 "더 보기"로 펼쳐 이만큼까지 보인다 (중요 기사가 몰려도 말없이 빠지지 않게) */
export const BRIEF_MORE_LIMIT = 10;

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
  options: { keepOrder?: boolean; limit?: number } = {},
): NewsArticle[] {
  const rank = { 긴급: 0, 주의: 1, 일반: 2 } as const;
  const seen = new Set<string>();
  const unique = articles.filter((a) => (seen.has(a.url) ? false : (seen.add(a.url), true)));
  const picked = unique.filter((a) => a.importance !== "일반" && isRelated(a, productWords) && !isOpinion(a));
  // keepOrder 이면 받은 순서 그대로 (네이버), 아니면 긴급 먼저·최신순
  const ordered = options.keepOrder
    ? picked
    : picked.sort((a, b) => rank[a.importance] - rank[b.importance] || b.publishedAt.localeCompare(a.publishedAt));
  return dedupeSimilar(ordered).slice(0, options.limit ?? BRIEF_LIMIT);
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
  options: { keepOrder?: boolean; limit?: number } = {},
): { items: NewsArticle[]; fallback: boolean } {
  const limit = options.limit ?? BRIEF_LIMIT;
  const important = pickImportant(articles, productWords, { ...options, limit });
  const seen = new Set<string>(important.map((a) => a.url));
  const related = articles.filter(
    (a) => (seen.has(a.url) ? false : (seen.add(a.url), true)) && isRelated(a, productWords) && !isOpinion(a),
  );
  const ordered = options.keepOrder ? related : related.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (important.length === 0) return { items: dedupeSimilar(ordered).slice(0, Math.max(BRIEF_FALLBACK_LIMIT, options.limit ?? 0)), fallback: true };
  // 꼭 볼 기사가 4건보다 적으면 남은 자리를 관련 최신 기사로 채운다 (칸이 휑해 보이지 않게. 꼭 볼 기사가 먼저 온다)
  const filled = dedupeSimilar([...important, ...ordered]).slice(0, limit);
  return { items: filled, fallback: false };
}

/** 국내·해외 공통 칸에 보여 줄 품목 수 (품목마다 국내 1건 + 해외 1건) */
export const COMMON_PRODUCT_LIMIT = 2;

export type CommonPick = { product: string; domestic: NewsArticle; overseas: NewsArticle };

/**
 * 국내·해외 공통 소식: 같은 품목을 국내 기사와 해외 기사가 함께 다룬 경우, 품목마다 국내·해외 최신 "중요" 기사를 1건씩 짝지어 보여 준다.
 * 중요 = 긴급·주의 기사이거나 제목에 가격·수급·수출입 같은 말이 있는 기사 (isCommonImportant).
 * (2026-12-03 팀 의견: "국내와 해외에서 동시에 나온 내용을 먼저 보고 싶다")
 * 두 쪽 모두 기사가 있는 품목 중 가장 최근 기사가 새로운 품목부터 COMMON_PRODUCT_LIMIT 개.
 * 국내 기사는 품목 이름이 category 에, 해외 기사는 product 에 있다. 의견 글은 뺀다.
 */
/**
 * 공통 칸에 넣을 "중요한" 기사 말: 가격·수급·공급·생산·수출입·관세처럼 업무에 영향을 주는 말 (한국어·영어)
 * 해외 기사는 한국어 번역 제목도 함께 본다. (2026-12-03: "제설제 피해 막는 화단 방풍막" 같은 약한 기사를 빼려고)
 */
export const COMMON_IMPORTANT_WORDS = [
  "가격", "값", "시세", "수급", "공급", "부족", "품귀", "생산", "증설", "감산", "가동", "중단", "수출", "수입", "관세", "반덤핑",
  "규제", "금지", "통제", "재고", "비축", "대란", "급등", "급락", "인상", "인하", "비용",
  "price", "prices", "cost", "costs", "supply", "shortage", "export", "import", "tariff", "duty", "duties",
  "production", "output", "capacity", "ban", "restriction", "outage", "shutdown", "closure",
];

/** 공통 칸에 넣을 만큼 중요한 기사인지: 긴급·주의 기사이거나, 제목(번역 제목 포함)에 가격·수급·수출입 같은 말이 있음 */
export function isCommonImportant(a: NewsArticle): boolean {
  if (a.importance !== "일반") return true;
  const titles = [a.title, a.titleKo ?? ""].map((t) => t.toLowerCase());
  return COMMON_IMPORTANT_WORDS.some((w) => titles.some((t) => titleHas(t, w)));
}

export function pickCommon(domestic: NewsArticle[], overseas: NewsArticle[], productNames: string[]): CommonPick[] {
  const newest = (list: NewsArticle[]) => [...list].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
  const pairs: CommonPick[] = [];
  for (const product of productNames) {
    // 중요 기사끼리만 짝짓는다 (2026-12-03 팀 결정)
    const d = newest(domestic.filter((a) => a.category === product && !isOpinion(a) && isCommonImportant(a)));
    const o = newest(overseas.filter((a) => a.product === product && !isOpinion(a) && isCommonImportant(a)));
    if (d && o) pairs.push({ product, domestic: d, overseas: o });
  }
  const latest = (p: CommonPick) => (p.domestic.publishedAt > p.overseas.publishedAt ? p.domestic.publishedAt : p.overseas.publishedAt);
  return pairs.sort((a, b) => latest(b).localeCompare(latest(a))).slice(0, COMMON_PRODUCT_LIMIT);
}

/** 홈 화면에 보여 줄 주요 소식 수 (홈 "알아둘 소식" 줄) */
export const HOME_TOP_LIMIT = 3;

const IMPORTANCE_RANK: Record<NewsArticle["importance"], number> = { 긴급: 0, 주의: 1, 일반: 2 };

/**
 * 홈 화면용 주요 소식: 뉴스 화면 맨 위 "주요 소식"과 같은 규칙(pickBrief)으로 국내·해외 칸을 고른 뒤,
 * 둘을 합쳐 긴급 → 주의 → 일반 순으로 3건까지 돌려준다. 같은 중요도는 최신순.
 * 넘겨받는 기사는 이미 최근 7일·AI 관련 적음 제외로 거른 것이어야 한다(public.ts 가 거른다).
 * keepOrder(네이버를 켰을 때)면 날짜로 다시 줄 세우지 않고 중요도로만 나눈다 (네이버가 준 순서를 지킨다).
 */
export function pickHomeTop(
  domestic: NewsArticle[],
  overseas: NewsArticle[],
  productWords: string[],
  options: { keepOrder?: boolean; limit?: number } = {},
): NewsArticle[] {
  const limit = options.limit ?? HOME_TOP_LIMIT;
  const picked = [
    ...pickBrief(domestic, productWords, { keepOrder: options.keepOrder, limit }).items,
    ...pickBrief(overseas, productWords, { limit }).items,
  ];
  // 같은 소식이 국내·해외에 함께 오면 하나만 둔다. 해외 기사는 한국어 번역 제목으로 견주어야 국내 기사와 비교된다 (2026-12-05)
  const kept = new Set(dedupeSimilar(picked.map((a, i) => ({ i, title: a.titleKo ?? a.title, summary: a.summary }))).map((x) => x.i));
  const merged = picked.filter((_, i) => kept.has(i));
  // Array.prototype.sort 는 같은 값이면 원래 순서를 지킨다(안정 정렬)
  merged.sort(
    (a, b) =>
      IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance] ||
      (options.keepOrder ? 0 : b.publishedAt.localeCompare(a.publishedAt)),
  );
  return merged.slice(0, limit);
}
