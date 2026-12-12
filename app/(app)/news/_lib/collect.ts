// 이 파일은 뉴스 모으기 역할을 한다.
// 세 출처(네이버, NewsData.io, KOTRA)에서 기사를 받아 같은 모양으로 맞추고,
// 검색어 규칙(keywords.ts)으로 거르고, 같은 제목은 하나로 합친다.
// 세 출처는 화면에서 서로 섞지 않으므로 결과도 출처별로 따로 돌려준다.
//   - 국내(네이버): 무역 이슈 4분류 + 품목별 뉴스
//   - 해외(NewsData.io): 품목별 영어 기사 (제목·본문 검색 뒤 제목이나 요약에 품목 이름이 있는 것만)
//   - KOTRA: 해외시장뉴스(나라·기간 검색) + 단신속보뉴스(나라 검색), 중국·인도·베트남·미국
//   - 정부 보도자료: 산업통상부·재정경제부·관세청 RSS 중 무역 관련 제목 (국내 무역 이슈의 "정부 발표")
//
// 이 파일은 "받아 오기"만 한다. DB에 저장하는 일은 run-collection.ts,
// 화면에 보여 줄 기사를 DB에서 읽는 일은 screen-data.ts 가 맡는다.
// 네이버 기사는 번역·요약 등 AI 처리를 절대 하지 않는다. 이 파일도 하지 않는다.
//
// 품목·제외어는 rules(NewsRules)로 받는다. 기본 규칙(keywords.ts)에 직원이 "품목·키워드" 화면에서 바꾼 것이 더해진 것이다.
// 넘기지 않으면 기본 규칙(DEFAULT_RULES)을 쓴다.

import { finlightPressName, type FinlightAdapter } from "../_adapters/finlight";
import type { ForeignGovAdapter } from "../_adapters/foreign-gov";
import type { GovPressAdapter } from "../_adapters/gov-press";
import type { KotraNewsAdapter } from "../_adapters/kotra";
import { KOTRA_MARKET_PAGE_SIZE, type KotraMarketAdapter } from "../_adapters/kotra-market";
import type { NaverNewsAdapter } from "../_adapters/naver-news";
import type { NewsDataAdapter } from "../_adapters/newsdata";
import { judgeImportance, type Importance } from "./importance";
import {
  DOMESTIC_CATEGORIES,
  DOMESTIC_DAYS,
  DOMESTIC_EXCLUDE_PRESS,
  DOMESTIC_NOT_NEWS_WORDS,
  DOMESTIC_PRODUCT_COMMON_EXCLUDE,
  DOMESTIC_PRODUCT_CONTEXT_WORDS,
  FOREIGN_GOV_TOPIC,
  GOV_CATEGORY,
  GOV_EXCLUDE_WORDS,
  GOV_IGNORE_WORDS,
  GOV_TRADE_WORDS,
  KOTRA_COUNTRIES,
  KOTRA_DAYS,
  KOTRA_EXTRA_TITLE_WORDS,
  SHIPPING_MARKET_WORDS,
  ZH_EXCLUDE_WORDS,
  ZH_GENERAL_TERMS,
  KO_TOPIC,
  ZH_BODY_QUERY,
  ZH_INDUSTRY_CONTEXT,
  ZH_INDUSTRY_TERMS,
  ZH_MARKET_TITLE_WORDS,
  ZH_STOCK_WORDS,
  ZH_TRADE_CHEMICAL_WORDS,
  ZH_TRADE_QUERY,
  ZH_LOOKALIKE_WORDS,
  ZH_PRODUCT_TERMS,
  ZH_QUERIES,
  ZH_TOPIC,
  OVERSEAS_CONSUMER_WORDS,
  OVERSEAS_CONTEXT_WORDS,
  OVERSEAS_EXCLUDE_SOURCES,
  NON_NEWS_SOURCES,
  FOREIGN_GOV_DROP,
  NON_NEWS_TITLE_PATTERNS,
  OVERSEAS_TRADE_TOPICS,
  TRADE_CHEMICAL_WORDS,
  type DomesticCategory,
  type Product,
} from "./keywords";
import { DEFAULT_RULES, OVERSEAS_QUERY_MAX, overseasQuery, type NewsRules } from "./rules";
import { dedupeSimilar, seoulYmdDaysAgo } from "./text";

/** 세 출처가 공통으로 쓰는 기사 모양 */
export type NewsArticle = {
  source: "naver" | "newsdata" | "kotra" | "gov" | "finlight"; // gov: 정부 보도자료, finlight: 한국어 경제 뉴스(연합뉴스·경제지)
  title: string; // 원문 제목
  titleKo?: string; // 한국어 번역 제목 (해외 기사만. 네이버 기사는 절대 번역하지 않는다)
  url: string; // 원문 주소
  press: string; // 언론사 (KOTRA 는 "KOTRA 해외시장뉴스" 또는 "KOTRA 단신속보")
  country?: string; // 나라 (KOTRA 만)
  category?: string; // 국내: 무역 이슈 분류 이름(예: "공급 차질") 또는 품목 이름(예: "요소")
  product?: string; // 품목 한글 이름 (해외만. 예: "요소")
  industry?: string; // 산업 분류 (KOTRA 해외시장뉴스만. 예: "농림수산식품,화학")
  topic?: string; // 무역 이슈 주제. KOTRA 정보 분류(예: "통상·규제") 또는 해외 뉴스 주제(예: "수출 통제")
  summary?: string; // 기사 요약. 비슷한 기사를 합칠 때만 쓰고, 저장하거나 화면에 보이지 않는다
  publishedAt: string; // ISO 문자열
  importance: Importance;
  savedAt?: string; // DB 에 저장된 시각 (화면에서 "지난 방문 이후 새 기사"를 셀 때 쓴다)
  aiNote?: string; // AI 가 "업무 관련이 적다"고 본 기사면 그 이유 (네이버 기사는 AI 에 넣지 않아 늘 비어 있다)
  aiSameAs?: string; // AI 가 "같은 사건을 먼저 다룬 기사"로 본 기사의 주소
};

/** 화면에 보이는 기사가 어디서 왔는지. sample: 가짜 기사, db: 예약 실행이 저장한 기사 */
export type SourceMode = "sample" | "db";

export type DomesticGroup = { key: string; label: string; articles: NewsArticle[] };
/** 국내 결과: 무역 이슈 4분류(issues)와 품목별(products)을 따로 담는다. */
export type DomesticResult = { mode: SourceMode; issues: DomesticGroup[]; products: DomesticGroup[]; savedAt?: string };
export type ArticleListResult = { mode: SourceMode; articles: NewsArticle[]; savedAt?: string };

/** 성공하면 결과를, 실패하면 오류 문구를 담는다. 한 출처가 실패해도 다른 출처는 보여 주기 위한 것이다. */
export type Outcome<T> = { ok: true; data: T } | { ok: false; error: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const KOTRA_MARKET_MAX_PAGES = 3;
/**
 * 해외 품목 검색 묶음마다 받는 쪽 수 (한 쪽 10건, 쪽마다 NewsData 사용량 1회).
 * 영어 일반 뉴스에는 품목 기사가 드물어(2026-12-01 확인: 가성소다·염화칼슘·소다회·인산 48시간 제목 기사 0~1건)
 * 1쪽만 보고, 아낀 사용량은 기사가 많은 "비료·원료 시장" 주제(5쪽)에 쓴다.
 */
const OVERSEAS_GROUP_PAGES = 1; // 해외시장뉴스: 나라마다 100건 × 3쪽까지만 본다

/** 같은 기사·거의 같은 기사는 하나만 남긴다. (자세한 규칙은 text.ts 의 dedupeSimilar) */
export const dedupeByTitle = dedupeSimilar;

const byNewest = (a: NewsArticle, b: NewsArticle) => b.publishedAt.localeCompare(a.publishedAt);

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

/** 국내 기사 중 의견 글·주식 기사이거나, 빼기로 한 언론사의 글인지 (수집할 때와 화면에 보일 때 함께 쓴다) */
export function isDomesticNotNews(title: string, press: string): boolean {
  return hasAny(title, DOMESTIC_NOT_NEWS_WORDS) || DOMESTIC_EXCLUDE_PRESS.some((p) => press.includes(p));
}

/** 국내 무역 이슈 분류의 제목 규칙에 맞는지 본다. */
export function matchesDomesticCategory(
  title: string,
  cat: DomesticCategory,
  commonExclude: string[] = DEFAULT_RULES.domesticExclude,
): boolean {
  if (!hasAny(title, cat.mustInclude)) return false;
  if (cat.alsoInclude && !hasAny(title, cat.alsoInclude)) return false;
  if (hasAny(title, cat.exclude) || hasAny(title, commonExclude)) return false;
  return true;
}

/**
 * 국내 품목 뉴스 규칙에 맞는지 본다.
 *   - 제목에 품목 이름이 있으면 남긴다
 *   - 요약에만 있으면 제목에 가격·수급·관세·가동 중단 같은 업계 말이 있을 때만 남긴다 ("공급망"은 업계 말로 치지 않음)
 *     (예: 요약에 가성소다가 나오는 "LG화학 PVC 설비 가동 중단" 기사는 남기고, 회사 수상 기사는 뺀다)
 *   - 제외어가 제목에 있으면 뺀다
 * 요약은 고르는 데에만 쓰고 화면에는 보이지 않는다.
 */
export function matchesDomesticProduct(
  title: string,
  description: string,
  product: Product,
  commonExclude: string[] = DEFAULT_RULES.domesticExclude,
): boolean {
  const excludes = [...commonExclude, ...DOMESTIC_PRODUCT_COMMON_EXCLUDE, ...(product.koExclude ?? [])];
  if (hasAny(title, excludes)) return false;
  if (hasAny(title, product.koTitleWords)) return true;
  // "공급망"의 "공급"은 업계 말로 치지 않는다 ("산업부 공급망 정책" 같은 기사가 요약 속 품목 이름만으로 걸리지 않게)
  const titleForContext = title.replaceAll("공급망", "");
  return hasAny(description, product.koTitleWords) && !hasAny(description, excludes) && hasAny(titleForContext, DOMESTIC_PRODUCT_CONTEXT_WORDS);
}

/** 해외 기사의 제외 규칙(제목 제외어, 언론사 openPR)에 걸리는지 본다. */
export function isExcludedOverseas(
  title: string,
  sourceName: string,
  excludeWords: string[] = DEFAULT_RULES.overseasExclude,
): boolean {
  const t = title.toLowerCase();
  const s = sourceName.toLowerCase().replace(/\s+/g, "");
  return (
    // 낱말 단위로 본다. ("ban" 이 "urban" 에 걸리지 않게. 앞부분이 맞으면 됨: forecast → forecasts)
    excludeWords.some((w) => hasWord(t, w, true)) ||
    OVERSEAS_EXCLUDE_SOURCES.some((w) => s.includes(w)) ||
    isNotNews(title, sourceName)
  );
}

const NON_NEWS_REGEXES = NON_NEWS_TITLE_PATTERNS.map((p) => new RegExp(p, "i"));
const NON_NEWS_SOURCE_KEYS = NON_NEWS_SOURCES.map((s) => s.replace(/\s+/g, ""));

/**
 * 뉴스가 아닌 것(학술지 논문, 주식 매매 자동 기사, 쇼핑 할인 글)인지 본다.
 * 수집할 때 빼고, 이미 저장된 것도 화면에 보여 줄 때 뺀다.
 */
/** 의견·칼럼·사설 칸 주소 (/opinion/, /columns/, /editorial/ 등) */
export const OPINION_URL = /\/(opinions?|editorials?|columns?|columnists?|op-ed)\//i;

/**
 * 열어도 읽을 수 없는 글 (2026-12-11 직원 입장 점검):
 *   - 제목이 "Protected:"·"Private:"로 시작하는 비밀번호 글
 *   - investing.com 의 실적 발표·투자 설명회 녹취(/transcripts/): 기사가 아니라 회사 홍보 녹취 (예: "Atlas Salt…북미 제설용 소금")
 */
const UNREADABLE_URL = /investing\.com\/.*\/transcripts?\//i;
export function isUnreadable(title: string, link?: string): boolean {
  return /^\s*(protected|private|보호된 글)\s*:/i.test(title) || (!!link && UNREADABLE_URL.test(link));
}

export function isNotNews(title: string, sourceName: string, link?: string): boolean {
  if (isUnreadable(title, link)) return true;
  const s = sourceName.toLowerCase().replace(/\s+/g, "");
  if (s && NON_NEWS_SOURCE_KEYS.some((k) => s.includes(k))) return true;
  // 주소에 의견·칼럼 칸이 있으면 기사가 아니라 의견 글 (2026-12-08: 인도 일간지 칼럼 "The country's soil pays the price for cheap urea")
  if (link && OPINION_URL.test(link)) return true;
  return NON_NEWS_REGEXES.some((r) => r.test(title));
}

/**
 * 해외 기사가 품목과 실제로 관련 있는지 본다.
 *   - 생활·소비자 기사(청소, 요리, 미용 등)는 뺀다
 *   - 제목에 품목 이름이 있으면 남긴다
 *   - 요약에만 있으면 제목에 가격·수출입·생산·보조금 같은 업계 말이 있을 때만 남긴다
 *     (예: 요약에 DAP가 나오는 "비료 보조금" 기사는 남기고, 요약에 염화마그네슘이 나오는 자동차 부식 시험 기사는 뺀다)
 */
export function isRelevantOverseas(title: string, description: string, terms: string[]): boolean {
  const t = title.toLowerCase();
  const all = `${t} ${description.toLowerCase()}`;
  if (OVERSEAS_CONSUMER_WORDS.some((w) => hasWord(all, w))) return false;
  if (terms.some((term) => hasWord(t, term))) return true;
  return terms.some((term) => hasWord(all, term)) && OVERSEAS_CONTEXT_WORDS.some((w) => hasWord(t, w, true));
}

/**
 * 영어 낱말이 들어 있는지 본다. 다른 낱말 속에 섞인 것은 치지 않는다.
 * (예: "stain" 은 "sustainability" 에서, "hair" 는 "chairman" 에서 찾지 않는다)
 * stem 이면 낱말의 앞부분만 맞으면 된다. (예: "manufactur" → manufacturer, manufacturing)
 */
/**
 * 이미 저장된 해외 품목 기사를 화면에 보일지 다시 본다 (요약은 저장하지 않아 제목만 본다. 2026-12-07)
 *   - 생활·소비자 기사(러닝화·미용 등)는 뺀다
 *   - 제목에 품목 영어 이름이 있으면 남긴다
 *   - 없으면(요약에만 있던 기사) 제목에 가격·수급·생산 같은 시장 말(OVERSEAS_CONTEXT_WORDS)이 있어야 남긴다
 * 규칙을 고치기 전에 저장된 기사(예: 수출 통제 기사가 황산암모늄 기사로)도 바로 빠지게 한다.
 */
export function keepStoredProductArticle(title: string, enTerms: string[]): boolean {
  const t = title.toLowerCase();
  if (OVERSEAS_CONSUMER_WORDS.some((w) => hasWord(t, w))) return false;
  if (enTerms.some((term) => hasWord(t, term.toLowerCase()))) return true;
  return OVERSEAS_CONTEXT_WORDS.some((w) => hasWord(t, w, true));
}

function hasWord(text: string, word: string, stem = false): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}${stem ? "" : "($|[^a-z])"}`).test(text);
}

export { overseasQuery };

/** 네이버 검색어 여러 개를 차례로 불러, 규칙에 맞는 21일 안의 기사를 네이버가 준 순서대로 모은다. */
async function searchNaverGroup(
  naver: NaverNewsAdapter,
  queries: string[],
  label: string,
  matches: (title: string, description: string) => boolean,
  productWords: string[],
  warn: (message: string) => void,
): Promise<NewsArticle[]> {
  const since = Date.now() - DOMESTIC_DAYS * DAY_MS;
  const found: NewsArticle[] = [];
  for (const query of queries) {
    let items;
    try {
      items = await naver.search(query, { display: 100, sort: "date" });
    } catch (e) {
      // 검색어 하나가 실패해도(시간 초과 등) 나머지 검색어는 계속 받는다.
      warn(`네이버 "${query}" 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    for (const it of items) {
      const time = new Date(it.publishedAt).getTime();
      if (!(time >= since)) continue; // 21일보다 오래됐거나 날짜를 모르면 뺀다
      if (isDomesticNotNews(it.title, it.press)) continue; // 칼럼·주식 기사, 빼기로 한 언론사
      if (!matches(it.title, it.description)) continue;
      found.push({
        source: "naver",
        title: it.title,
        url: it.originalLink || it.naverLink,
        press: it.press,
        category: label,
        summary: it.description,
        publishedAt: it.publishedAt,
        importance: judgeImportance(it.title, productWords),
      });
    }
  }
  return dedupeByTitle(found);
}

/**
 * 국내 뉴스 (네이버). 무역 이슈 4분류와 품목별 뉴스를 따로 모은다.
 * 네이버가 준 순서를 바꾸지 않고, 제목·언론사·날짜·링크만 남긴다. 번역·요약은 하지 않는다.
 */
export async function fetchDomestic(
  naver: NaverNewsAdapter,
  rules: NewsRules = DEFAULT_RULES,
  warn: (message: string) => void = () => {},
): Promise<{ issues: DomesticGroup[]; products: DomesticGroup[] }> {
  const issues: DomesticGroup[] = [];
  for (const cat of DOMESTIC_CATEGORIES) {
    const articles = await searchNaverGroup(
      naver,
      cat.queries,
      cat.label,
      (t) => matchesDomesticCategory(t, cat, rules.domesticExclude),
      rules.productWords,
      warn,
    );
    issues.push({ key: cat.key, label: cat.label, articles });
  }

  const products: DomesticGroup[] = [];
  for (const p of rules.activeProducts) {
    const articles = await searchNaverGroup(
      naver,
      p.koQueries,
      p.ko,
      (t, d) => matchesDomesticProduct(t, d, p, rules.domesticExclude),
      rules.productWords,
      warn,
    );
    products.push({ key: p.en, label: p.ko, articles });
  }

  return { issues, products };
}

/**
 * 품목 검색어를 100자(NewsData 검색어 한도) 안에서 여러 품목씩 묶는다.
 * 예전에는 품목마다 1번씩(26번) 찾아 하루 무료 사용량(200회)을 금방 썼다. 묶으면 7~8번이면 된다.
 */
export function groupOverseasQueries(products: Product[]): { query: string; products: Product[] }[] {
  const groups: { query: string; products: Product[] }[] = [];
  for (const product of products) {
    const part = overseasQuery(product);
    // 해외 검색어를 모두 끈 품목은 찾지 않는다 (빈 말이 "… OR " 로 붙지 않게)
    if (!part) continue;
    const last = groups.at(-1);
    if (last && `${last.query} OR ${part}`.length <= OVERSEAS_QUERY_MAX) {
      last.query = `${last.query} OR ${part}`;
      last.products.push(product);
    } else {
      groups.push({ query: part, products: [product] });
    }
  }
  return groups;
}

/**
 * 해외 뉴스 (NewsData.io). 품목 검색어를 몇 개씩 묶어 제목·본문 검색을 하고(묶음마다 2쪽),
 * 제목이나 요약에 품목 이름이 실제로 있는 기사만 그 품목 기사로 남긴 뒤 최신순으로 놓는다.
 * 한 기사에 여러 품목이 나오면 품목·키워드 화면 순서로 먼저 맞는 품목 하나로 본다.
 */
export async function fetchOverseas(
  newsdata: NewsDataAdapter,
  warn: (message: string) => void = () => {},
  rules: NewsRules = DEFAULT_RULES,
): Promise<NewsArticle[]> {
  const found: NewsArticle[] = [];

  groups: for (const group of groupOverseasQueries(rules.activeProducts)) {
    let page: string | undefined;
    for (let n = 0; n < OVERSEAS_GROUP_PAGES; n++) {
      let result;
      try {
        result = await newsdata.search(group.query, page);
      } catch (e) {
        // 하루 사용량(무료 200회)이 끝났거나 오류가 나면, 여기까지 받은 기사는 살리고 멈춘다.
        warn(`${group.products[0].ko} 등부터 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
        break groups;
      }
      for (const it of result.items) {
        if (!it.title || isExcludedOverseas(it.title, it.sourceName, rules.overseasExclude)) continue;
        // 묶음 밖 품목이 나온 기사도 있으므로(예: 가성소다 기사에 소다회도 나옴) 켜 둔 품목 전체에서 찾는다
        const product = rules.activeProducts.find((p) =>
          isRelevantOverseas(it.title, it.description, p.enTerms.map((t) => t.toLowerCase())),
        );
        if (!product) continue;
        found.push({
          source: "newsdata",
          title: it.title,
          url: it.link,
          press: it.sourceName,
          product: product.ko,
          summary: it.description,
          publishedAt: it.publishedAt,
          importance: judgeImportance(it.title, rules.productWords),
        });
      }
      page = result.nextPage;
      if (!page) break;
    }
  }

  return dedupeByTitle(found).sort(byNewest);
}

/** 해외 무역 이슈 중 해상 물류 주제 이름 */
const SHIPPING_TOPIC = "해상 물류";

/**
 * 해외 무역 이슈 기사를 남길지 (수집할 때와 화면에 보일 때(예전에 저장된 기사) 모두 쓴다)
 *   - 주제마다 정한 제외어(titleExclude)가 제목에 있으면 뺀다
 *   - 해상 물류는 제목에 화학·비료 말(품목 영어 이름 포함)이 있거나, 세계 운임·주요 항로 소식이면 남긴다
 */
export function keepTradeArticle(topic: string | undefined, title: string, rules: NewsRules = DEFAULT_RULES): boolean {
  const t = title.toLowerCase();
  // 주제마다 정한 제외어(퀴즈·사건 기사 등): 규칙이 생기기 전에 저장된 기사도 화면에서 뺀다
  const exclude = OVERSEAS_TRADE_TOPICS.find((x) => x.label === topic)?.titleExclude ?? [];
  if (exclude.some((w) => hasWord(t, w, true))) return false;
  if (topic !== SHIPPING_TOPIC) return true;
  const chemical = [...TRADE_CHEMICAL_WORDS, ...rules.activeProducts.flatMap((p) => p.enTerms)].map((w) => w.toLowerCase());
  return SHIPPING_MARKET_WORDS.some((w) => hasWord(t, w, true)) || chemical.some((w) => hasWord(t, w, true));
}

/**
 * 해외 무역 이슈 (NewsData.io). 주제마다 제목 검색으로 찾는다. (수출 통제, 반덤핑·관세, 해상 물류, 비료·원료 시장)
 *   - 제목에 주제 말이 있어야 남긴다
 *   - 수출 통제·반덤핑은 제목이나 요약에 화학·비료 관련 말이 있어야 남긴다
 *   - 뉴스가 아닌 것(주식 자동 기사 등)과 생활 기사는 뺀다
 * 하루 사용량이 끝나면 여기까지 받은 기사는 살리고 멈춘다.
 */
export async function fetchOverseasTrade(
  newsdata: NewsDataAdapter,
  warn: (message: string) => void = () => {},
  rules: NewsRules = DEFAULT_RULES,
): Promise<NewsArticle[]> {
  const chemical = [...TRADE_CHEMICAL_WORDS, ...rules.activeProducts.flatMap((p) => p.enTerms)].map((w) => w.toLowerCase());
  const found: NewsArticle[] = [];

  topics: for (const topic of OVERSEAS_TRADE_TOPICS) {
    let page: string | undefined;
    for (let n = 0; n < (topic.pages ?? 1); n++) {
      let result;
      try {
        result = await newsdata.search(topic.query, page, { inTitle: topic.inTitle });
      } catch (e) {
        warn(`무역 이슈 "${topic.label}"부터 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
        break topics;
      }
      for (const it of result.items) {
        if (!it.title || isExcludedOverseas(it.title, it.sourceName, rules.overseasExclude)) continue;
        const t = it.title.toLowerCase();
        const all = `${t} ${it.description.toLowerCase()}`;
        if (OVERSEAS_CONSUMER_WORDS.some((w) => hasWord(all, w))) continue;
        if (!topic.titleWords.some((w) => hasWord(t, w, true))) continue;
        if (topic.titleAlso && !topic.titleAlso.some((w) => hasWord(t, w, true))) continue;
          if (topic.needChemical && !chemical.some((w) => hasWord(all, w, true))) continue;
        if (!keepTradeArticle(topic.label, it.title, rules)) continue; // 해상 물류: 한 지역 항만·광고 기사 빼기
        found.push({
          source: "newsdata",
          title: it.title,
          url: it.link,
          press: it.sourceName,
          category: topic.label,
          topic: topic.label,
          summary: it.description,
          publishedAt: it.publishedAt,
          importance: judgeImportance(it.title, rules.productWords),
        });
      }
      page = result.nextPage;
      if (!page) break;
    }
  }

  return dedupeByTitle(found).sort(byNewest);
}

/** 한국어 낱말들을 NewsData 검색어로 묶는다 (빈칸이 있는 말은 따옴표). 100자를 넘으면 나눈다. */
function koQueries(words: string[]): string[] {
  const out: string[] = [];
  for (const w of [...new Set(words)]) {
    const part = /\s/.test(w) ? `"${w}"` : w;
    const last = out.at(-1);
    if (last && `${last} OR ${part}`.length <= OVERSEAS_QUERY_MAX) out[out.length - 1] = `${last} OR ${part}`;
    else out.push(part);
  }
  return out;
}

/**
 * 국내 뉴스 (NewsData 한국어 기사, 네이버 대신). 네이버와 같은 두 묶음을 만든다.
 *   - 무역 이슈 4분류: 분류마다 "제목에 있어야 할 말"로 제목 검색(2쪽) 뒤 네이버 때와 같은 분류 규칙으로 거른다
 *   - 품목 뉴스: 품목 제목 단어(요소수·염화칼슘 등)를 묶어 제목 검색(1쪽)과 본문 검색(2쪽) 뒤 국내 품목 규칙(matchesDomesticProduct)으로 거른다
 * 칼럼·주식 기사와 빼기로 한 언론사는 뺀다. 기사에는 topic = "국내 기사", category = 분류 또는 품목 이름을 붙인다.
 * 하루 사용량이 끝났거나 오류가 나면 여기까지 받은 기사는 살리고 멈춘다(stop 으로 알림).
 */
/** 국내 품목 본문 검색 쪽 수 (검색 묶음마다. 쪽마다 NewsData 사용량 1회) */
const PRODUCT_BODY_PAGES = 2;

export async function fetchDomesticFromNewsData(
  newsdata: NewsDataAdapter,
  warn: (message: string) => void = () => {},
  rules: NewsRules = DEFAULT_RULES,
): Promise<{ issues: DomesticGroup[]; products: DomesticGroup[] }> {
  const toArticle = (it: { title: string; link: string; sourceName: string; description: string; publishedAt: string }, label: string): NewsArticle => ({
    source: "newsdata",
    title: it.title,
    url: it.link,
    press: it.sourceName,
    category: label,
    topic: KO_TOPIC,
    summary: it.description,
    publishedAt: it.publishedAt,
    importance: judgeImportance(it.title, rules.productWords),
  });
  const search = async (query: string, pages: number, inTitle = true) => {
    const items = [];
    let page: string | undefined;
    for (let n = 0; n < pages; n++) {
      const result = await newsdata.search(query, page, { inTitle, language: "ko" });
      items.push(...result.items);
      page = result.nextPage;
      if (!page) break;
    }
    return items.filter((it) => it.title && !isDomesticNotNews(it.title, it.sourceName) && !isNotNews(it.title, it.sourceName, it.link));
  };

  const issues: DomesticGroup[] = DOMESTIC_CATEGORIES.map((cat) => ({ key: cat.key, label: cat.label, articles: [] }));
  const products: DomesticGroup[] = rules.activeProducts.map((p) => ({ key: p.en, label: p.ko, articles: [] }));
  try {
    for (const [i, cat] of DOMESTIC_CATEGORIES.entries()) {
      for (const query of koQueries(cat.mustInclude)) {
        for (const it of await search(query, 2)) {
          if (matchesDomesticCategory(it.title, cat, rules.domesticExclude)) issues[i].articles.push(toArticle(it, cat.label));
        }
      }
    }
    // 품목: 제목 검색(1쪽)에 더해 본문 검색(PRODUCT_BODY_PAGES 쪽)도 한다. 한국어 기사는 제목에 품목 이름이 드물어서다
    // (2026-12-02 확인: 제목 검색 0건, 본문 검색에서 "제설제 살포", "LG화학 PVC 설비 가동 중단(요약에 가성소다)" 등이 잡힘).
    // 본문 검색은 상관없는 기사가 많아, 제목에 품목 이름이 있거나 요약에 품목 이름 + 제목에 업계 말이 있는 것만 남긴다.
    const productWords = rules.activeProducts.flatMap((p) => p.koTitleWords);
    for (const [query, pages, inTitle] of [
      ...koQueries(productWords).map((q) => [q, 1, true] as const),
      ...koQueries(productWords).map((q) => [q, PRODUCT_BODY_PAGES, false] as const),
    ]) {
      for (const it of await search(query, pages, inTitle)) {
        const i = rules.activeProducts.findIndex((p) => matchesDomesticProduct(it.title, it.description, p, rules.domesticExclude));
        if (i >= 0) products[i].articles.push(toArticle(it, rules.activeProducts[i].ko));
      }
    }
  } catch (e) {
    warn(`국내 뉴스(NewsData) 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
  }
  const byNew = (g: DomesticGroup) => ({ ...g, articles: dedupeByTitle(g.articles).sort(byNewest) });
  return { issues: issues.map(byNew), products: products.map(byNew) };
}

/** finlight 한 번 수집에서 넘기는 최대 쪽 수 (한 쪽 100건, 쪽마다 사용량 1회. 무료는 한 달 5,000회) */
export const FINLIGHT_MAX_PAGES = 25;
/** 처음 수집할 때(또는 오래 쉬었을 때) 거슬러 올라갈 시간. finlight 무료는 12시간 늦게 들어온다 */
export const FINLIGHT_LOOKBACK_HOURS = 36;

/**
 * 국내 뉴스 (finlight 한국어 경제 뉴스: 연합뉴스·한국경제·매일경제·서울경제·조선비즈·뉴스핌 등).
 * finlight 는 한국어 검색어가 맞지 않아서(2026-12-02 확인: "요소수"로 찾으면 상관없는 기사가 옴)
 * 최근 한국어 기사를 최신순으로 통째로 받은 뒤, 네이버·NewsData 때와 같은 규칙으로 직접 거른다.
 *   - 무역 이슈 4분류: 제목 규칙 (matchesDomesticCategory)
 *   - 품목 뉴스: 제목에 품목 이름, 또는 요약에 품목 이름 + 제목에 업계 말 (matchesDomesticProduct)
 * since 보다 오래된 기사가 나오거나 FINLIGHT_MAX_PAGES 쪽을 넘기면 멈춘다. 요약은 고르는 데만 쓰고 저장하지 않는다.
 * 기사에는 source = "finlight", category = 분류 또는 품목 이름, 언론사 자리에 한글 언론사 이름을 넣는다.
 */
export async function fetchDomesticFromFinlight(
  finlight: FinlightAdapter,
  warn: (message: string) => void = () => {},
  rules: NewsRules = DEFAULT_RULES,
  since: string = new Date(Date.now() - FINLIGHT_LOOKBACK_HOURS * 60 * 60 * 1000).toISOString(),
): Promise<{ issues: DomesticGroup[]; products: DomesticGroup[]; scanned: number }> {
  const issues: DomesticGroup[] = DOMESTIC_CATEGORIES.map((cat) => ({ key: cat.key, label: cat.label, articles: [] }));
  const products: DomesticGroup[] = rules.activeProducts.map((p) => ({ key: p.en, label: p.ko, articles: [] }));
  let scanned = 0;
  try {
    let cursor: string | undefined;
    for (let page = 0; page < FINLIGHT_MAX_PAGES; page++) {
      const result = await finlight.search({ languages: ["ko"], from: since, limit: 100, cursor });
      for (const it of result.items) {
        if (it.publishedAt && it.publishedAt < since) continue;
        scanned++;
        const press = finlightPressName(it.domain);
        if (isDomesticNotNews(it.title, press) || isNotNews(it.title, press)) continue;
        const make = (label: string): NewsArticle => ({
          source: "finlight",
          title: it.title,
          url: it.link,
          press,
          category: label,
          summary: it.summary,
          publishedAt: it.publishedAt,
          importance: judgeImportance(it.title, rules.productWords),
        });
        for (const [i, cat] of DOMESTIC_CATEGORIES.entries()) {
          if (matchesDomesticCategory(it.title, cat, rules.domesticExclude)) issues[i].articles.push(make(cat.label));
        }
        const p = rules.activeProducts.findIndex((prod) => matchesDomesticProduct(it.title, it.summary, prod, rules.domesticExclude));
        if (p >= 0) products[p].articles.push(make(rules.activeProducts[p].ko));
      }
      const oldest = result.items.at(-1)?.publishedAt;
      cursor = result.nextCursor;
      if (!cursor || (oldest && oldest < since)) break;
      if (page === FINLIGHT_MAX_PAGES - 1) warn(`finlight: ${FINLIGHT_MAX_PAGES}쪽까지만 받고 멈춤 (기사가 많아 일부 오래된 기사는 빠졌을 수 있음)`);
    }
  } catch (e) {
    warn(`국내 뉴스(finlight) 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
  }
  const byNew = (g: DomesticGroup) => ({ ...g, articles: dedupeByTitle(g.articles).sort(byNewest) });
  return { issues: issues.map(byNew), products: products.map(byNew), scanned };
}

/** 정부 보도자료 제목이 회사 무역 업무와 관련 있는지 (무역 말 또는 회사 품목 이름이 있고, 빼는 말이 없음) */
export function isGovTradeTitle(title: string, rules: NewsRules = DEFAULT_RULES): boolean {
  if (hasAny(title, GOV_EXCLUDE_WORDS) || hasAny(title, rules.domesticExclude)) return false;
  const t = GOV_IGNORE_WORDS.reduce((x, w) => x.replaceAll(w, " "), title); // "관세청" 의 "관세"는 무역 말로 치지 않는다
  return hasAny(t, GOV_TRADE_WORDS) || hasAny(t, rules.activeProducts.flatMap((p) => p.koTitleWords));
}

/**
 * 정부 보도자료 (산업통상부·재정경제부·관세청 RSS). 키가 필요 없고 사용량 제한도 없다.
 * 부처마다 최근 10~40건을 받아, 무역 관련 제목만 최근 DOMESTIC_DAYS 일 것만 남긴다.
 * 기사에는 source = "gov", category = "정부 발표", 언론사 자리에 부처 이름을 넣는다. (공공누리 제1유형: 출처 표시)
 * 한 부처가 실패해도 다른 부처는 받는다 (warn 으로 알림).
 */
export async function fetchGovPress(
  gov: GovPressAdapter,
  warn: (message: string) => void = () => {},
  rules: NewsRules = DEFAULT_RULES,
): Promise<NewsArticle[]> {
  const since = new Date(Date.now() - DOMESTIC_DAYS * DAY_MS).toISOString();
  const found: NewsArticle[] = [];
  for (const feed of gov.feeds) {
    try {
      for (const it of await gov.listLatest(feed)) {
        if (it.publishedAt && it.publishedAt < since) continue;
        if (!isGovTradeTitle(it.title, rules)) continue;
        found.push({
          source: "gov",
          title: it.title,
          url: it.link,
          press: it.ministry,
          category: GOV_CATEGORY,
          publishedAt: it.publishedAt,
          importance: judgeImportance(it.title, rules.productWords),
        });
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e));
    }
  }
  // 제목이 비슷해도 합치지 않는다: "11월 수출입 동향"(산업통상부)과 "11월 수출입 현황"(관세청)은 다른 자료다. 같은 주소만 하나로.
  const seen = new Set<string>();
  return found.filter((a) => !seen.has(a.url) && seen.add(a.url)).sort(byNewest);
}

/**
 * 해외 정부 발표 (미국 관보·미국 무역대표부·EU 집행위원회). 키·사용량 제한 없음.
 * 기관마다 최근 글을 받아 기관별 무역 규칙(feed.keep, linkMustInclude)에 맞고 최근 KOTRA_DAYS(30)일 안인 것만 남긴다.
 * 기사에는 source = "gov", topic = "해외 정부 발표", country = "미국"/"EU", 언론사 자리에 기관 이름을 넣는다.
 * 영어 제목은 저장 뒤 해외 기사처럼 한국어로 번역한다. 한 기관이 실패해도 다른 기관은 받는다.
 */
/** 해외 정부 발표 중 기관별로 빼기로 한 제목인지 (FOREIGN_GOV_DROP) */
export function isDroppedForeignGov(title: string, publisher: string): boolean {
  return FOREIGN_GOV_DROP[publisher]?.test(title) ?? false;
}

export async function fetchForeignGovPress(
  gov: ForeignGovAdapter,
  warn: (message: string) => void = () => {},
  rules: NewsRules = DEFAULT_RULES,
): Promise<NewsArticle[]> {
  const since = new Date(Date.now() - KOTRA_DAYS * DAY_MS).toISOString();
  const found: NewsArticle[] = [];
  for (const feed of gov.feeds) {
    try {
      for (const it of await gov.listLatest(feed)) {
        if (it.publishedAt && it.publishedAt < since) continue;
        if (feed.linkMustInclude && !it.link.includes(feed.linkMustInclude)) continue;
        if (!feed.keep.test(it.title) || isDroppedForeignGov(it.title, it.publisher)) continue;
        found.push({
          source: "gov",
          title: it.title,
          url: it.link,
          press: it.publisher,
          country: it.country,
          topic: FOREIGN_GOV_TOPIC,
          publishedAt: it.publishedAt,
          importance: judgeImportance(it.title, rules.productWords),
        });
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e));
    }
  }
  // 미국 관보는 같은 제목의 공고가 여러 건(예비·최종 판정 등) 올라온다. 주소가 다르면 모두 남긴다.
  const seen = new Set<string>();
  return found.filter((a) => !seen.has(a.url) && seen.add(a.url)).sort(byNewest);
}

/**
 * 중국 원문 기사 제목이 어느 품목 기사인지 정한다.
 *   - 헷갈리는 말(磷酸铁锂 등)을 지운 제목에 품목의 중국어 이름이 정확히 있어야 그 품목 (켜 둔 품목만)
 *   - 품목은 아니어도 비료 일반(化肥·钾肥 등)이거나, 업계 소식(合成氨·硫酸 등 + 가격·생산·설비 말)이면 "" (품목 없이 전체에만 보임)
 *   - 둘 다 아니거나, 빼는 말(减肥·肥胖 등)이 있으면 null (버림)
 * NewsData 중국어 제목 검색은 "化肥"로 찾아도 "肥胖" 같은 기사를 줄 때가 있어 여기서 다시 확인한다.
 */
export function zhProductOf(title: string, activeProducts: string[]): string | null {
  if (ZH_EXCLUDE_WORDS.some((w) => title.includes(w))) return null;
  if (isZhLocalSnowNews(title)) return null;
  const t = ZH_LOOKALIKE_WORDS.reduce((x, w) => x.replaceAll(w, " "), title);
  for (const [product, terms] of ZH_PRODUCT_TERMS) {
    if (terms.some((w) => t.includes(w))) return activeProducts.includes(product) ? product : null;
  }
  if (ZH_GENERAL_TERMS.some((w) => t.includes(w))) return "";
  // 업계 소식: 품목과 이어진 업계 말 + 가격·생산·설비 같은 말이 함께 있어야 한다
  return ZH_INDUSTRY_TERMS.some((w) => t.includes(w)) && ZH_INDUSTRY_CONTEXT.some((w) => t.includes(w)) ? "" : null;
}

/**
 * 본문 검색으로 받은 중국 기사가 어느 품목 기사인지: 제목이 시황·화학 기사이고(주식 시세 기사 제외),
 * 제목이나 요약에 품목 중국어 이름이 있어야 한다. 아니면 null.
 */
/**
 * 중국 지방의 제설 작업 소식인지 (2026-12-11 전체 점검: "平顺县备下80吨融雪剂…基层治理", "北京…零融雪剂试点" 같은 지방 행정 기사).
 * 제설제(融雪剂) 기사는 제목에 가격·수출·생산 같은 시황 말(ZH_MARKET_TITLE_WORDS)이 있을 때만 시장 소식으로 본다.
 */
export function isZhLocalSnowNews(title: string): boolean {
  return title.includes("融雪剂") && !ZH_MARKET_TITLE_WORDS.some((w) => title.includes(w));
}

export function zhBodyProductOf(title: string, description: string, activeProducts: string[]): string | null {
  if (ZH_STOCK_WORDS.some((w) => title.includes(w))) return null;
  if (!ZH_MARKET_TITLE_WORDS.some((w) => title.includes(w))) return null;
  const fromTitle = zhProductOf(title, activeProducts);
  if (fromTitle !== null) return fromTitle;
  return zhProductOf(`${title} ${description}`, activeProducts);
}

/** 중국 무역 키워드(수출 통제 등) 기사가 회사와 관련 있는지: 품목 이름이나 화공·화학품·비료 말이 제목에 있어야 한다 */
export function zhTradeProductOf(title: string, activeProducts: string[]): string | null {
  const product = zhProductOf(title, activeProducts);
  if (product !== null) return product;
  if (ZH_EXCLUDE_WORDS.some((w) => title.includes(w))) return null;
  return ZH_TRADE_CHEMICAL_WORDS.some((w) => title.includes(w)) ? "" : null;
}

/**
 * 중국 원문 뉴스 (NewsData 중국어 기사). 세 가지로 찾는다.
 *   1) 제목 검색: 품목 중국어 이름·업계 말 (ZH_QUERIES, 묶음마다 2쪽) — 제목에 품목 이름이 정확히 있는 기사
 *   2) 본문 검색: 제목은 시황·화학 기사이고 본문에 품목 시세가 나오는 기사 (ZH_BODY_QUERY, 2쪽)
 *   3) 무역 키워드 제목 검색: 수출 통제·법정검사·반덤핑 중 화학·비료 기사 (ZH_TRADE_QUERY, 1쪽)
 * 한국어 제목은 저장한 뒤 해외 기사와 함께 번역한다.
 * 하루 사용량이 끝났거나 오류가 나면 여기까지 받은 기사는 살리고 멈춘다.
 */
export async function fetchChineseNews(
  newsdata: NewsDataAdapter,
  warn: (message: string) => void = () => {},
  rules: NewsRules = DEFAULT_RULES,
): Promise<NewsArticle[]> {
  const active = rules.activeProducts.map((p) => p.ko);
  const found: NewsArticle[] = [];
  const searches: { query: string; inTitle: boolean; pages: number; productOf: (title: string, description: string) => string | null }[] = [
    ...ZH_QUERIES.map((query) => ({ query, inTitle: true, pages: 2, productOf: (t: string) => zhProductOf(t, active) })),
    { query: ZH_BODY_QUERY, inTitle: false, pages: 2, productOf: (t: string, d: string) => zhBodyProductOf(t, d, active) },
    { query: ZH_TRADE_QUERY, inTitle: true, pages: 1, productOf: (t: string) => zhTradeProductOf(t, active) },
  ];
  queries: for (const { query, inTitle, pages, productOf } of searches) {
    let page: string | undefined;
    for (let n = 0; n < pages; n++) {
      let result;
      try {
        result = await newsdata.search(query, page, { inTitle, language: "zh" });
      } catch (e) {
        warn(`중국 원문 뉴스 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
        break queries;
      }
      for (const it of result.items) {
        if (!it.title || isNotNews(it.title, it.sourceName, it.link)) continue;
        const product = productOf(it.title, it.description);
        if (product === null) continue;
        found.push({
          source: "newsdata",
          title: it.title,
          url: it.link,
          press: it.sourceName,
          product: product || undefined,
          topic: ZH_TOPIC,
          summary: it.description,
          publishedAt: it.publishedAt,
          importance: judgeImportance(it.title, rules.productWords),
        });
      }
      page = result.nextPage;
      if (!page) break;
    }
  }
  return dedupeByTitle(found).sort(byNewest);
}

/**
 * KOTRA 소식. 두 가지를 합친다.
 *   1) 해외시장뉴스: 중국·인도·베트남·미국 각각 최근 30일 기사 (나라·기간으로 검색)
 *   2) 해외시장뉴스 품목 검색: 모든 나라에서 제목에 회사 품목 이름(또는 비료·화학물질)이 든 최근 30일 기사
 *      (예: 알제리 요소비료, 요르단 인산염처럼 4개 나라 밖의 회사 관련 기사)
 *   3) 단신속보뉴스: 나라마다 제목의 "[중국]" 같은 표시로 검색해 최근 30일 소식
 */
export async function fetchKotra(
  market: KotraMarketAdapter,
  short: KotraNewsAdapter,
  rules: NewsRules = DEFAULT_RULES,
  warn: (message: string) => void = () => {},
): Promise<NewsArticle[]> {
  const since = Date.now() - KOTRA_DAYS * DAY_MS;
  const fromYmd = seoulYmdDaysAgo(KOTRA_DAYS);
  const toYmd = seoulYmdDaysAgo(0);
  const found: NewsArticle[] = [];

  for (const country of KOTRA_COUNTRIES) {
    for (let pageNo = 1; pageNo <= KOTRA_MARKET_MAX_PAGES; pageNo++) {
      let page;
      try {
        page = await market.listByCountry(country, fromYmd, toYmd, pageNo);
      } catch (e) {
        // 나라 하나가 실패해도 다른 나라와 단신속보는 계속 받는다.
        warn(`KOTRA 해외시장뉴스 ${country} 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
        break;
      }
      for (const it of page.items) {
        if (!it.title) continue;
        found.push({
          source: "kotra",
          title: it.title,
          url: it.link,
          press: "KOTRA 해외시장뉴스",
          country: it.country || country,
          industry: it.industry,
          topic: it.infoType,
          publishedAt: it.publishedAt,
          importance: judgeImportance(it.title, rules.productWords),
        });
      }
      if (page.items.length < KOTRA_MARKET_PAGE_SIZE || pageNo * KOTRA_MARKET_PAGE_SIZE >= page.totalCount) break;
    }
  }

  // 품목 이름 검색: 검색어마다 1번 호출. 제목에 품목 단어가 실제로 있고 제외어가 없는 기사만 남긴다.
  const titleSearches = [
    ...rules.activeProducts.map((p) => ({
      word: p.ko,
      keep: (t: string) =>
        hasAny(t, p.koTitleWords) && !hasAny(t, [...DOMESTIC_PRODUCT_COMMON_EXCLUDE, ...(p.koExclude ?? [])]),
    })),
    ...KOTRA_EXTRA_TITLE_WORDS.map((w) => ({ word: w, keep: (t: string) => t.includes(w) })),
  ];
  for (const { word, keep } of titleSearches) {
    let page;
    try {
      page = await market.searchTitle(word, fromYmd, toYmd);
    } catch (e) {
      warn(`KOTRA 해외시장뉴스 품목 검색 "${word}" 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    for (const it of page.items) {
      if (!it.title || !keep(it.title)) continue;
      found.push({
        source: "kotra",
        title: it.title,
        url: it.link,
        press: "KOTRA 해외시장뉴스",
        country: it.country,
        industry: it.industry,
        topic: it.infoType,
        publishedAt: it.publishedAt,
        importance: judgeImportance(it.title, rules.productWords),
      });
    }
  }

  // 단신속보: 나라마다 최신 100건을 받아 최근 30일 것만 남긴다. (나라당 1번 호출)
  for (const country of KOTRA_COUNTRIES) {
    let page;
    try {
      page = await short.listLatestByCountry(country);
    } catch (e) {
      // 단신속보가 실패해도(활용신청 전 등) 해외시장뉴스는 그대로 저장한다.
      warn(`KOTRA 단신속보 ${country} 받지 못함: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    for (const it of page.items) {
      const time = new Date(it.publishedAt).getTime();
      if (Number.isFinite(time) && time < since) continue;
      if (it.country !== country) continue; // 제목에 다른 나라 이름이 섞인 소식은 뺀다
      found.push({
        source: "kotra",
        title: it.title,
        url: it.link,
        press: "KOTRA 단신속보",
        country: it.country,
        publishedAt: it.publishedAt,
        importance: judgeImportance(it.title, rules.productWords),
      });
    }
  }

  return dedupeByTitle(found).sort(byNewest);
}
