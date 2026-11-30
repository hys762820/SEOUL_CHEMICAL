// 이 파일은 뉴스 화면에 보여 줄 기사 준비 역할을 한다.
// 화면을 열 때 외부 API를 부르지 않고, 예약 실행이 저장해 둔 기사(news_articles 표)를 읽는다.
//   - 직원이 "품목·키워드" 화면에서 바꾼 규칙을 적용한다: 꺼 둔 품목의 기사는 보이지 않는다
//   - 직원이 숨긴 기사와, 공통 제외어가 제목에 들어간 기사는 보이지 않는다 (제외어를 더하면 이미 저장된 기사도 바로 빠진다)
//   - 중요도(긴급·주의·일반)는 지금 규칙으로 다시 매긴다 (회사 품목 + 긴급 단어 → 긴급)
//   - 화면 위에 보여 줄 출처별 수집 상태(마지막 성공·실패)도 함께 준비한다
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
import { judgeImportance } from "./importance";
import { DOMESTIC_CATEGORIES } from "./keywords";
import { friendlyError } from "./messages";
import type { NewsRules } from "./rules";
import { hiddenLinks, loadRules } from "./settings-store";
import { readArticles, type StoredArticles } from "./store";

const RUN_SOURCE: Record<NewsArticle["source"], string> = {
  naver: "news-naver",
  newsdata: "news-newsdata",
  kotra: "news-kotra",
};

const SOURCE_LABEL: Record<NewsArticle["source"], string> = {
  naver: "국내 (네이버)",
  newsdata: "해외 (NewsData)",
  kotra: "KOTRA",
};

/** 화면 위에 보여 줄 출처 하나의 수집 상태 */
export type CollectionStatus = {
  source: NewsArticle["source"];
  label: string;
  state: "ok" | "partial" | "failed" | "never" | "sample";
  at?: string; // 마지막 수집 시각 (ISO)
  message?: string; // 실패·일부 실패 이유 (알기 쉬운 말)
  lastSuccessAt?: string; // 마지막으로 성공한 시각 (지금이 실패일 때 함께 보여 준다)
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

const byNewest = (a: NewsArticle, b: NewsArticle) => b.publishedAt.localeCompare(a.publishedAt);

/** 공통 제외어가 제목에 들어 있는지. 국내는 그대로, 해외는 소문자로 비교한다. KOTRA 는 제외어가 없다. */
function hasExcludedWord(a: NewsArticle, rules: NewsRules): boolean {
  if (a.source === "naver") return rules.domesticExclude.some((w) => a.title.includes(w));
  if (a.source === "newsdata") {
    const t = a.title.toLowerCase();
    return rules.overseasExclude.some((w) => t.includes(w));
  }
  return false;
}

/** 지금 규칙으로 중요도를 다시 매기고, 숨긴 기사와 제외어가 들어간 기사를 뺀다. */
function prepare(articles: NewsArticle[], rules: NewsRules, hidden: Set<string>): NewsArticle[] {
  return articles
    .filter((a) => !hidden.has(a.url) && !hasExcludedWord(a, rules))
    .map((a) => ({ ...a, importance: judgeImportance(a.title, rules.productWords) }));
}

/** 저장된 네이버 기사를 무역 이슈 분류별, 사용 중인 품목별로 나눈다. 저장된 순서를 바꾸지 않는다. */
function groupDomestic(articles: NewsArticle[], rules: NewsRules): { issues: DomesticGroup[]; products: DomesticGroup[] } {
  return {
    issues: DOMESTIC_CATEGORIES.map((cat) => ({
      key: cat.key,
      label: cat.label,
      articles: articles.filter((a) => a.category === cat.label),
    })),
    products: rules.activeProducts.map((p) => ({
      key: p.en,
      label: p.ko,
      articles: articles.filter((a) => a.category === p.ko),
    })),
  };
}

async function loadDomestic(rules: NewsRules, hidden: Set<string>): Promise<DomesticResult> {
  const stored = await readOrEmpty("naver");
  if (await shouldShowStored("naver", stored)) {
    return { mode: "db", ...groupDomestic(prepare(stored.articles, rules, hidden), rules), savedAt: stored.savedAt };
  }
  return { mode: "sample", ...(await fetchDomestic(sampleNaverNews, rules)) };
}

async function loadOverseas(rules: NewsRules, hidden: Set<string>): Promise<ArticleListResult> {
  const stored = await readOrEmpty("newsdata");
  if (await shouldShowStored("newsdata", stored)) {
    const active = new Set(rules.activeProducts.map((p) => p.ko));
    // 예전에 저장된 학술지·주식 자동 기사 같은 "뉴스가 아닌 것"과, 꺼 둔 품목의 기사는 보여 주지 않는다.
    const articles = prepare(stored.articles, rules, hidden)
      .filter((a) => !isNotNews(a.title, a.press))
      .filter((a) => !a.product || active.has(a.product))
      .sort(byNewest);
    return { mode: "db", articles, savedAt: stored.savedAt };
  }
  // 샘플 해외 기사에는 미리 적어 둔 샘플 번역을 붙인다.
  const articles = await fetchOverseas(sampleNewsData, undefined, rules);
  const ko = await sampleTranslator.translate(articles.map((a) => a.title));
  return { mode: "sample", articles: articles.map((a, i) => ({ ...a, titleKo: ko[i] ?? undefined })) };
}

async function loadKotra(rules: NewsRules, hidden: Set<string>): Promise<ArticleListResult> {
  const stored = await readOrEmpty("kotra");
  if (await shouldShowStored("kotra", stored)) {
    return { mode: "db", articles: prepare(stored.articles, rules, hidden).sort(byNewest), savedAt: stored.savedAt };
  }
  return { mode: "sample", articles: await fetchKotra(sampleKotraMarket, sampleKotraNews, rules) };
}

type RunRow = { source: string; started_at: string; success: boolean; note: string | null; error: string | null };

/** 출처별 마지막 수집 상태를 collection_runs 에서 읽는다. */
async function loadStatus(modes: Partial<Record<NewsArticle["source"], "sample" | "db">>): Promise<CollectionStatus[]> {
  const sources: NewsArticle["source"][] = ["naver", "newsdata", "kotra"];
  let rows: RunRow[] = [];
  try {
    const { data } = await createSupabaseAdminClient()
      .from("collection_runs")
      .select("source, started_at, success, note, error")
      .like("source", "news-%")
      .order("started_at", { ascending: false })
      .limit(60);
    rows = (data ?? []) as RunRow[];
  } catch {
    rows = [];
  }

  return sources.map((source): CollectionStatus => {
    const label = SOURCE_LABEL[source];
    const mine = rows.filter((r) => r.source === RUN_SOURCE[source]);
    const last = mine[0];
    if (!last) return { source, label, state: modes[source] === "sample" ? "sample" : "never" };
    if (last.note?.startsWith("API 키 없음")) return { source, label, state: "sample", at: last.started_at };
    if (last.success) return { source, label, state: "ok", at: last.started_at };
    const lastSuccess = mine.find((r) => r.success);
    // 실패했지만 새 기사를 일부라도 저장했으면 "일부 실패"
    const savedSome = /새로 저장 [1-9]/.test(last.note ?? "");
    return {
      source,
      label,
      state: savedSome ? "partial" : "failed",
      at: last.started_at,
      message: friendlyError(last.error ?? ""),
      lastSuccessAt: lastSuccess?.started_at,
    };
  });
}

/** 세 출처의 화면용 기사와 수집 상태, 지금 쓰는 품목 이름을 준비한다. 하나가 실패해도 나머지는 그대로 돌려준다. */
export async function loadNewsForScreen() {
  const [rules, hidden] = await Promise.all([loadRules(), hiddenLinks()]);
  const domestic = await settle(() => loadDomestic(rules, hidden));
  const overseas = await settle(() => loadOverseas(rules, hidden));
  const kotra = await settle(() => loadKotra(rules, hidden));
  const status = await loadStatus({
    naver: domestic.ok ? domestic.data.mode : undefined,
    newsdata: overseas.ok ? overseas.data.mode : undefined,
    kotra: kotra.ok ? kotra.data.mode : undefined,
  });
  return {
    domestic,
    overseas,
    kotra,
    status,
    productNames: rules.activeProducts.map((p) => p.ko),
    productWords: rules.productWords, // 브리핑에서 회사 품목 관련 기사인지 볼 때 쓴다
    hiddenCount: hidden.size,
  };
}
