// 이 파일은 뉴스 화면에 보여 줄 기사 준비 역할을 한다.
// 화면을 열 때 외부 API를 부르지 않고, 예약 실행이 저장해 둔 기사(news_articles 표)를 읽는다.
// 어떤 출처가 실제 키로 한 번도 수집된 적이 없거나(키 없음, 아직 수집 전) 읽기에 실패하면
// 그 출처만 1단계 샘플(가짜 기사)을 보여 주고, 화면에 "샘플 데이터"라고 표시한다.
// 실제로 수집했는데 조건에 맞는 기사가 0건이면 샘플 대신 "기사가 없습니다"를 보여 준다. (가짜 기사로 오해하지 않게)

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { sampleKotraNews } from "../_adapters/kotra/sample";
import { sampleKotraMarket } from "../_adapters/kotra-market/sample";
import { sampleNaverNews } from "../_adapters/naver-news/sample";
import { sampleNewsData } from "../_adapters/newsdata/sample";
import { sampleTranslator } from "../_adapters/translator/sample";
import {
  isNotNews,
  fetchDomestic,
  fetchKotra,
  fetchOverseas,
  type ArticleListResult,
  type DomesticGroup,
  type DomesticResult,
  type NewsArticle,
  type Outcome,
} from "./collect";
import { ACTIVE_PRODUCTS, DOMESTIC_CATEGORIES } from "./keywords";
import { readArticles, type StoredArticles } from "./store";

const RUN_SOURCE: Record<NewsArticle["source"], string> = {
  naver: "news-naver",
  newsdata: "news-newsdata",
  kotra: "news-kotra",
};

/** 이 출처를 실제 키로 수집에 성공한 기록(collection_runs)이 있는지 본다. */
async function hasRealCollection(source: NewsArticle["source"]): Promise<boolean> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("collection_runs")
    .select("id")
    .eq("source", RUN_SOURCE[source])
    .eq("success", true)
    .not("note", "like", "API 키 없음%")
    .limit(1);
  return !error && (data ?? []).length > 0;
}

/** 저장된 기사가 있거나 실제로 수집한 적이 있으면 DB 내용을 그대로 보여 준다. */
async function shouldShowStored(source: NewsArticle["source"], stored: StoredArticles): Promise<boolean> {
  return stored.articles.length > 0 || (await hasRealCollection(source));
}

/** 저장된 기사를 읽는다. 표가 아직 없는 등 읽기에 실패하면 빈 목록으로 보고 샘플로 넘어간다. */
async function readOrEmpty(source: NewsArticle["source"]): Promise<StoredArticles> {
  try {
    return await readArticles(source);
  } catch (e) {
    // 표가 아직 DB에 없을 때(마이그레이션 반영 전)도 여기로 온다. 화면은 샘플로 정상 동작하므로 경고로만 남긴다.
    console.warn(`[news] 저장된 기사 읽기 실패 (${source}), 샘플을 보여 줍니다:`, e instanceof Error ? e.message : e);
    return { articles: [] };
  }
}

async function settle<T>(run: () => Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 저장된 네이버 기사를 무역 이슈 분류별, 품목별로 나눈다. 저장된 순서를 바꾸지 않는다. */
function groupDomestic(articles: NewsArticle[]): { issues: DomesticGroup[]; products: DomesticGroup[] } {
  return {
    issues: DOMESTIC_CATEGORIES.map((cat) => ({
      key: cat.key,
      label: cat.label,
      articles: articles.filter((a) => a.category === cat.label),
    })),
    products: ACTIVE_PRODUCTS.map((p) => ({
      key: p.en,
      label: p.ko,
      articles: articles.filter((a) => a.category === p.ko),
    })),
  };
}

const byNewest = (a: NewsArticle, b: NewsArticle) => b.publishedAt.localeCompare(a.publishedAt);

async function loadDomestic(): Promise<DomesticResult> {
  const stored = await readOrEmpty("naver");
  if (await shouldShowStored("naver", stored)) {
    return { mode: "db", ...groupDomestic(stored.articles), savedAt: stored.savedAt };
  }
  return { mode: "sample", ...(await fetchDomestic(sampleNaverNews)) };
}

async function loadOverseas(): Promise<ArticleListResult> {
  const stored = await readOrEmpty("newsdata");
  if (await shouldShowStored("newsdata", stored)) {
    // 예전에 저장된 학술지·주식 자동 기사 같은 "뉴스가 아닌 것"은 보여 주지 않는다.
    const articles = stored.articles.filter((a) => !isNotNews(a.title, a.press)).sort(byNewest);
    return { mode: "db", articles, savedAt: stored.savedAt };
  }
  // 샘플 해외 기사에는 미리 적어 둔 샘플 번역을 붙인다.
  const articles = await fetchOverseas(sampleNewsData);
  const ko = await sampleTranslator.translate(articles.map((a) => a.title));
  return { mode: "sample", articles: articles.map((a, i) => ({ ...a, titleKo: ko[i] ?? undefined })) };
}

async function loadKotra(): Promise<ArticleListResult> {
  const stored = await readOrEmpty("kotra");
  if (await shouldShowStored("kotra", stored)) {
    return { mode: "db", articles: stored.articles.sort(byNewest), savedAt: stored.savedAt };
  }
  return { mode: "sample", articles: await fetchKotra(sampleKotraMarket, sampleKotraNews) };
}

/** 세 출처의 화면용 기사를 차례로 준비한다. 하나가 실패해도 나머지는 그대로 돌려준다. */
export async function loadNewsForScreen() {
  const domestic = await settle(loadDomestic);
  const overseas = await settle(loadOverseas);
  const kotra = await settle(loadKotra);
  return { domestic, overseas, kotra };
}
