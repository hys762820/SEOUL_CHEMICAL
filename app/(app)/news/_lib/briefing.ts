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
import { BRIEFING_GOV_TRADE_WORDS, BRIEFING_OPINION_WORDS, BRIEFING_RELATED_WORDS, GOV_IGNORE_WORDS, TRADE_CHEMICAL_WORDS } from "./keywords";
import { dropSameEvent } from "./same-event";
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
 * 주요 소식 칸 하나에 한 번에 보이는 기사 수. 칸 높이를 이 건수에 맞춰 고정한다.
 * 3건을 넘는 기사는 칸 안에서 스크롤해서 본다 (2026-12-05 사용자 결정: "더 보기/접기" 버튼 대신 스크롤).
 */
export const BRIEF_SHOWN = 3;
/** 주요 소식 칸마다 스크롤로 이만큼까지 보인다 (중요 기사가 몰려도 말없이 빠지지 않게) */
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

/** 홈 화면에 보여 줄 주요 소식 수 (홈 "알아둘 소식" 줄. 2026-12-07 사용자 결정: 3 → 5건) */
export const HOME_TOP_LIMIT = 5;

/**
 * 홈에서 맨 앞에 올리는 덤핑·반덤핑 말 ("반덤핑"은 "덤핑"에 걸린다).
 * 2026-12-07 사용자 결정: "화학 산업 + 무역과 관련된 진짜 중요한 소식, 특히 덤핑·반덤핑"
 */
export const HOME_DUMPING_WORDS = ["덤핑", "dumping", "antidumping"];
/** 덤핑 기사는 드물어서(60일에 2건꼴) 최근 7일이 아니라 이 기간까지 본다 */
export const HOME_DUMPING_DAYS = 30;
/** 홈에서 덤핑 다음으로 올리는 무역 조치 말 (관세·수출입 규제 등) */
export const HOME_TRADE_WORDS = [
  ...BRIEFING_GOV_TRADE_WORDS,
  "수출 제한", "수입 금지", "수출입 규제", "export ban", "import ban", "safeguard",
];

/**
 * 홈에서 "화학 산업 기사"로 보는 말 (회사 품목이 아니어도 된다. 2026-12-07 사용자 결정).
 * 정부 발표도 이 말이나 회사 품목 이름이 제목(해외는 번역 제목 포함)에 있어야 홈에 오른다
 * (예: "내년도 할당관세 추진", "美 301조 과잉생산 관세 TF"처럼 화학 말이 없는 발표는 뺀다).
 */
// "소재"는 뺀다: 전기차·배터리·반도체 소재 기사까지 걸려서 (2026-12-07 사용자 의견 "전기차면 화학 산업이 아니지 않아?")
export const HOME_CHEMICAL_WORDS = [
  ...BRIEFING_RELATED_WORDS.filter((w) => w !== "소재"),
  ...TRADE_CHEMICAL_WORDS,
  "화학물질", "화학제품", "산염", "나트륨", "칼륨", "칼슘", "황산", "질산", "인산", "염산", "구연산", "수산화",
  "수지", "플라스틱", "폴리", "프로필렌", "벤젠", "메탄올", "소다회", "가성소다",
  "acid", "sodium", "potassium", "calcium", "resin", "polymer", "plastic", "polyethylene", "polypropylene", "methanol", "benzene", "nitrite",
];

const IMPORTANCE_RANK: Record<NewsArticle["importance"], number> = { 긴급: 0, 주의: 1, 일반: 2 };
const DAY_MS = 24 * 60 * 60 * 1000;

function titleHasAny(a: NewsArticle, words: string[]): boolean {
  const titles = [a.title, a.titleKo ?? ""].map((t) => withoutLookalikes(t.toLowerCase()));
  return words.some((w) => titles.some((t) => titleHas(t, w)));
}

/**
 * 무역 이슈 묶음에서 빼는 말: 회사와 먼 산업만 다룬 무역 기사, 무역 조치가 아닌 관세청 소식 (2026-12-07)
 * (무역 이슈는 품목 제한 없이 받지만 "반도체 수출 통제", "관세 체납자 명단공개" 같은 기사는 업무와 멀다)
 */
export const HOME_TRADE_EXCLUDE = [
  "반도체", "자동차", "중국차", "車", "전기차", "배터리", "철강", "스마트폰", "TSMC",
  "체납", "마약", "밀수", "직구",
  "chip", "semiconductor", "automaker", "electric vehicle", "steel", "smartphone", "tsmc",
];

/**
 * 주요 소식 고르기. 뉴스 화면 맨 위 "주요 소식"(국내·해외 칸)과 홈 화면 "알아둘 소식"이 같은 순서를 쓴다
 * (2026-12-07 사용자 결정: 홈 5건 = 주요 소식 맨 위 기사들. 두 곳 기준이 달라 헷갈려서 맞췄다).
 * 순서는 2026-12-07 서울케미칼 미팅 결정 "무역 이슈 > 화학 원료 전반 > 회사 품목":
 *   1) 무역 이슈 속보 — 품목 제한 없이 (반덤핑, 미국 관세, 희토류 수출 통제 등)
 *      1-1) 덤핑·반덤핑: 최근 30일 (드물어서 7일보다 길게 본다)
 *      1-2) 그 밖의 무역 조치(관세·수출 금지·수출 통제 등): 최근 7일
 *      회사와 먼 산업만 다룬 기사·관세청 체납 소식 등(HOME_TRADE_EXCLUDE)은 뺀다
 *      무역 이슈 안에서는 "우리 회사에 가까운 기사"를 먼저 둔다: 국내 기사(한국에 직접 영향)이거나 제목에 화학·품목 말이 있는 기사.
 *      그 밖의 해외 일반 무역 기사(예: "캐나다 총리, 트럼프 관세 협상에서 물러서")는 그 뒤 (2026-12-07 직원 입장 점검)
 *   2) 화학 원료 전반 소식 (회사 품목이 아닌 화학·원료 기사): 최근 7일
 *   3) 회사 품목 소식: 최근 7일
 *   2)·3)은 뉴스 화면 "주요 소식" 규칙(pickBrief: 긴급·주의 먼저, 없으면 관련 최신 기사)으로 고른 기사다.
 * 각 묶음 안에서는 긴급 → 주의 → 일반, 최신순. 의견 글과 AI 관련 적음(덤핑 제외)은 뺀다. 같은 기사·같은 소식은 하나만 둔다.
 * (그 전 순서 "품목 3건 + 덤핑·무역 2건"은 같은 날 미팅 결정으로 바뀌었다)
 * now 를 주지 않으면 날짜로 거르지 않는다 (자동 테스트용).
 * keepOrder(네이버를 켰을 때)면 날짜로 다시 줄 세우지 않는다 (네이버가 준 순서를 지킨다).
 */
export function pickHeadlines(
  domestic: NewsArticle[],
  overseas: NewsArticle[],
  productWords: string[],
  options: { keepOrder?: boolean; now?: number } = {},
): NewsArticle[] {
  const within = (a: NewsArticle, days: number) =>
    options.now === undefined || !a.publishedAt || new Date(a.publishedAt).getTime() >= options.now - days * DAY_MS;
  const recent = (a: NewsArticle) => within(a, BRIEF_DAYS) && !a.aiNote;
  const all = [...domestic, ...overseas];
  const isProduct = (a: NewsArticle) => titleHasAny(a, productWords);
  const isChemical = (a: NewsArticle) => isProduct(a) || titleHasAny(a, HOME_CHEMICAL_WORDS);
  // "관세청"·"관세행정"의 "관세"는 무역 말로 치지 않는다 (관세청 행사·체납 소식이 무역 이슈로 걸리지 않게)
  const tradeTitle = (a: NewsArticle): NewsArticle => {
    const strip = (t: string) => GOV_IGNORE_WORDS.reduce((x, w) => x.replaceAll(w, " "), t);
    return { ...a, title: strip(a.title), titleKo: a.titleKo ? strip(a.titleKo) : a.titleKo };
  };
  const tradeOk = (a: NewsArticle) => !isOpinion(a) && !titleHasAny(a, HOME_TRADE_EXCLUDE);
  const domesticUrls = new Set(domestic.map((a) => a.url));
  // 우리 회사에 가까운 무역 기사: 국내 기사이거나 화학·품목 말이 있거나 한국을 다룬 기사
  const nearUs = (a: NewsArticle) => domesticUrls.has(a.url) || isChemical(a) || titleHasAny(a, ["한국", "korea", "korean"]);
  const order = (list: NewsArticle[]) =>
    // Array.prototype.sort 는 같은 값이면 원래 순서를 지킨다(안정 정렬)
    [...list].sort(
      (a, b) =>
        IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance] ||
        (options.keepOrder ? 0 : b.publishedAt.localeCompare(a.publishedAt)),
    );

  const dumpingAll = order(all.filter((a) => within(a, HOME_DUMPING_DAYS) && titleHasAny(tradeTitle(a), HOME_DUMPING_WORDS) && tradeOk(a)));
  const tradeAll = order(all.filter((a) => recent(a) && titleHasAny(tradeTitle(a), HOME_TRADE_WORDS) && tradeOk(a)));
  // 덤핑 → 그 밖의 무역 조치 순서는 지키되, 각 묶음에서 우리 회사에 가까운 기사를 먼저, 해외 일반 무역 기사는 맨 뒤로
  const dumping = dumpingAll.filter(nearUs);
  const trade = [...tradeAll.filter(nearUs), ...dumpingAll.filter((a) => !nearUs(a)), ...tradeAll.filter((a) => !nearUs(a))];
  const brief = [
    ...pickBrief(domestic.filter(recent), productWords, { keepOrder: options.keepOrder, limit: BRIEF_MORE_LIMIT }).items,
    ...pickBrief(overseas.filter(recent), productWords, { limit: BRIEF_MORE_LIMIT }).items,
  ].filter((a) => isChemical(a) && !isOpinion(a));
  const chemical = order(brief.filter((a) => !isProduct(a)));
  const products = order(brief.filter(isProduct));

  // 같은 기사(주소)는 한 번만, 같은 소식이 국내·해외에 함께 오면 하나만 둔다.
  // 해외 기사는 한국어 번역 제목으로 견주어야 국내 기사와 비교된다 (2026-12-05)
  const seen = new Set<string>();
  const picked = [...dumping, ...trade, ...chemical, ...products].filter((a) => (seen.has(a.url) ? false : (seen.add(a.url), true)));
  const kept = new Set(dedupeSimilar(picked.map((a, i) => ({ i, title: a.titleKo ?? a.title, summary: a.summary }))).map((x) => x.i));
  // 제목이 달라도 같은 사건(같은 무역 조치·같은 나라 또는 같은 운하, 3일 안)은 하나만 (same-event.ts, 목록과 같은 규칙)
  return dropSameEvent(picked.filter((_, i) => kept.has(i)), [...productWords, ...HOME_CHEMICAL_WORDS]);
}

/** 홈 화면용 주요 소식: pickHeadlines 의 맨 앞 5건 (국내·해외를 합친 순서) */
export function pickHomeTop(
  domestic: NewsArticle[],
  overseas: NewsArticle[],
  productWords: string[],
  options: { keepOrder?: boolean; limit?: number; now?: number } = {},
): NewsArticle[] {
  return pickHeadlines(domestic, overseas, productWords, options).slice(0, options.limit ?? HOME_TOP_LIMIT);
}
