// 이 파일은 뉴스 화면에 보여 줄 기사 준비 역할을 한다.
// 화면을 열 때 외부 API를 부르지 않고, 예약 실행이 저장해 둔 기사(news_articles 표)를 읽는다.
//   - 직원이 "품목·키워드" 화면에서 바꾼 규칙을 적용한다: 꺼 둔 품목의 기사는 보이지 않는다
//   - 직원이 숨긴 기사와, 공통 제외어가 제목에 들어간 기사는 보이지 않는다 (제외어를 더하면 이미 저장된 기사도 바로 빠진다)
//   - 내가 스크랩한 기사는 내 뉴스 탭·주요 소식에서 빠지고 내 스크랩 탭에서만 보인다 ("스크랩 빼기"를 누르면 다시 돌아온다).
//     스크랩은 직원마다 따로다 (2026-12-10). 모두가 보는 홈에서는 빼지 않는다
//   - AI 가 같은 사건이라고 본 기사는 하나만 보인다. AI 가 "관련 적음"으로 본 기사는 AI_FILTER_MODE 에 따라 표시만 하거나 뺀다
//   - 중요도(긴급·주의·일반)는 지금 규칙으로 다시 매긴다 (회사 품목 + 긴급 단어 → 긴급)
//   - 화면 위에 보여 줄 출처별 수집 상태(마지막 성공·실패)도 함께 준비한다
// 어떤 출처가 실제 키로 한 번도 수집된 적이 없거나(키 없음, 아직 수집 전) 읽기에 실패하면
// 그 출처만 1단계 샘플(가짜 기사)을 보여 주고, 화면에 "샘플 데이터"라고 표시한다.
// 실제로 수집했는데 조건에 맞는 기사가 0건이면 샘플 대신 "기사가 없습니다"를 보여 준다. (가짜 기사로 오해하지 않게)

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { sampleFinlight } from "../_adapters/finlight/sample";
import { sampleForeignGov } from "../_adapters/foreign-gov/sample";
import { sampleGovPress } from "../_adapters/gov-press/sample";
import { sampleKotraNews } from "../_adapters/kotra/sample";
import { sampleKotraMarket } from "../_adapters/kotra-market/sample";
import { sampleNaverNews } from "../_adapters/naver-news/sample";
import { sampleNewsData } from "../_adapters/newsdata/sample";
import { sampleTranslator } from "../_adapters/translator/sample";
import {
  isDomesticNotNews,
  isGovTradeTitle,
  keepTradeArticle,
  matchesDomesticCategory,
  isNotNews,
  isUnreadable,
  isZhLocalSnowNews,
  fetchDomestic,
  fetchDomesticFromFinlight,
  fetchDomesticFromNewsData,
  fetchForeignGovPress,
  isDroppedForeignGov,
  keepStoredProductArticle,
  fetchGovPress,
  fetchKotra,
  fetchOverseas,
  type ArticleListResult,
  type DomesticGroup,
  type DomesticResult,
  type NewsArticle,
  type Outcome,
} from "./collect";
import { judgeImportance, titleHas } from "./importance";
import { applyAiJudgment, cleanPress, sameTitleKoPerUrl } from "./text";
import { HOME_CHEMICAL_WORDS } from "./briefing";
import { dropSameEvent, dropSameEventByGroup } from "./same-event";
import { AI_FILTER_MODE, PRODUCT_HS, DOMESTIC_CATEGORIES, GOV_CATEGORY, KO_TOPIC, KOTRA_ENABLED, NAVER_ENABLED, ZH_EXCLUDE_WORDS, ZH_TOPIC } from "./keywords";
import { mergePartnerDomestic, showOverseasTopic } from "./partner-trade";
import { friendlyError } from "./messages";
import type { NewsRules } from "./rules";
import { deleteExpiredHiddenArticles, hiddenLinks, loadRules } from "./settings-store";
import { scrappedLinks } from "./scrap-store";
import { deleteOldNaverArticles, loadHomeRanking, OTHER_RETENTION_DAYS, readArticles, type StoredArticles } from "./store";

/**
 * 화면으로 보내는 기사 기간: DB 에 보관하는 90일 전부. 화면은 기본으로 최근 30일만 보이고,
 * "직접 설정"으로 90일 전까지 고를 수 있다 (2026-12-03). 네이버는 약관상 21일 그대로.
 */
const VIEW_MAX_DAYS = OTHER_RETENTION_DAYS;

const RUN_SOURCE: Record<NewsArticle["source"], string> = {
  naver: "news-naver",
  newsdata: "news-newsdata",
  kotra: "news-kotra",
  gov: "news-gov",
  finlight: "news-finlight",
};

const SOURCE_LABEL: Record<NewsArticle["source"], string> = {
  naver: "국내 (네이버)",
  // 네이버를 끄면 국내 뉴스도 NewsData 에서 받는다
  newsdata: NAVER_ENABLED ? "해외 (NewsData)" : "NewsData (국내·해외·중국)",
  kotra: "KOTRA",
  gov: "정부 보도자료",
  finlight: "finlight",
};

/** 화면 위에 보여 줄 출처 하나의 수집 상태 */
export type CollectionStatus = {
  source: NewsArticle["source"];
  label: string;
  state: "ok" | "partial" | "failed" | "never" | "sample";
  at?: string; // 마지막 수집 시각 (ISO)
  message?: string; // 실패·일부 실패 이유 (알기 쉬운 말)
  lastSuccessAt?: string; // 마지막으로 성공한 시각 (지금이 실패일 때 함께 보여 준다)
  /** 이번엔 실패했지만 최근(RECOVER_HOURS 안)에 정상 수집한 적이 있어 다음 수집 때 알아서 다시 받는 경우. 직원이 할 일이 없어 화면 점은 초록으로 둔다 (2026-12-11) */
  recovers?: boolean;
};

/** 마지막 정상 수집이 이 시간 안이면 한 번 실패는 '알아서 회복'으로 본다. 하루 두 번(7시·13시) 수집하므로 두 번 연달아 실패하면 넘는다 */
export const RECOVER_HOURS = 20;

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

/**
 * 저장된 기사를 읽는다.
 * 표가 아직 DB에 없으면(마이그레이션 반영 전) 빈 목록으로 보고 샘플로 넘어간다.
 * 그 밖의 읽기 오류는 그대로 던져서, 화면 칸에 "불러오지 못했습니다"로 보이게 한다. ("기사 없음"으로 오해하지 않게)
 */
async function readOrEmpty(source: NewsArticle["source"]): Promise<StoredArticles> {
  try {
    return await readArticles(source, source === "naver" ? undefined : VIEW_MAX_DAYS);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (/does not exist|Could not find the table|schema cache/i.test(message)) {
      console.warn(`[news] 기사 표가 아직 없어 샘플을 보여 줍니다 (${source}):`, message);
      return { articles: [] };
    }
    throw e;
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
  // 열어도 읽을 수 없는 글(비밀번호 글, 투자 설명회 녹취)은 어느 출처든 뺀다 (2026-12-11)
  if (isUnreadable(a.title, a.url)) return true;
  // 국내: 제외어, 그리고 칼럼·주식 기사·빼기로 한 언론사 (이 규칙이 생기기 전에 저장된 기사도 화면에서 뺀다)
  if (a.source === "naver" || (a.source === "gov" && !a.country) || a.source === "finlight" || a.topic === KO_TOPIC) {
    return rules.domesticExclude.some((w) => a.title.includes(w)) || isDomesticNotNews(a.title, a.press);
  }
  if (a.source === "newsdata" || a.source === "gov") {
    // 해외 기사·해외 정부 발표(영어)
    const t = a.title.toLowerCase();
    return rules.overseasExclude.some((w) => titleHas(t, w)); // 낱말 단위 ("ban" 이 "urban" 에 걸리지 않게)
  }
  return false;
}

/** 지금 규칙으로 중요도를 다시 매기고(해외는 번역 제목 포함), 숨긴 기사와 제외어가 들어간 기사를 뺀다. */
function prepare(articles: NewsArticle[], rules: NewsRules, hidden: Set<string>): NewsArticle[] {
  // AI 판단: 같은 사건을 다룬 기사는 먼저 저장된 하나만, "관련 적음"은 AI_FILTER_MODE 가 "hide" 일 때만 뺀다
  return applyAiJudgment(articles.filter((a) => !hidden.has(a.url) && !hasExcludedWord(a, rules)), AI_FILTER_MODE === "hide")
    // 해외 기사는 한국어 번역 제목도 함께 본다 (중국 원문 기사는 한국어 제목이 있어야 "요소 수출 금지" 같은 말이 잡힌다)
    .map((a) => ({
      ...a,
      press: cleanPress(a.press),
      importance: judgeImportance(a.titleKo ? `${a.title} ${a.titleKo}` : a.title, rules.productWords),
    }));
}

/** 저장된 네이버 기사를 무역 이슈 분류별, 사용 중인 품목별로 나눈다. 저장된 순서를 바꾸지 않는다. */
function groupDomestic(articles: NewsArticle[], rules: NewsRules): { issues: DomesticGroup[]; products: DomesticGroup[] } {
  return {
    // 분류 규칙을 화면에서도 다시 본다: 규칙을 고치기 전에 저장된 기사도 바로 빠지게 (예: 2026-12-03 농축산물·인물 기사 제외)
    issues: DOMESTIC_CATEGORIES.map((cat) => ({
      key: cat.key,
      label: cat.label,
      articles: articles.filter((a) => a.category === cat.label && (a.source === "naver" || matchesDomesticCategory(a.title, cat, rules.domesticExclude))),
    })),
    products: rules.activeProducts.map((p) => ({
      key: p.en,
      label: p.ko,
      articles: articles.filter((a) => a.category === p.ko),
    })),
  };
}

/**
 * 정부 보도자료(국내 무역 이슈의 "정부 발표")를 읽는다. 최근 DOMESTIC_DAYS 일, 최신순.
 * 한 번도 수집하지 않았으면 샘플 보도자료를, 읽기에 실패하면(예: 마이그레이션 반영 전) 빈 목록을 준다.
 * (정부 보도자료를 못 읽어도 나머지 국내 뉴스는 보이게 한다)
 */
async function loadGov(rules: NewsRules, hidden: Set<string>): Promise<{ mode: "sample" | "db"; articles: NewsArticle[] }> {
  try {
    const stored = await readArticles("gov", VIEW_MAX_DAYS);
    if (await shouldShowStored("gov", stored)) {
      // 나라가 있는 것은 해외 정부 발표라 국내 칸에서 뺀다 (해외 무역 이슈에 보인다)
      // 정부 발표 규칙도 화면에서 다시 본다 (예: 2026-12-03 "물류"·"포상" 규칙 변경이 저장된 발표에도 바로 적용)
      return {
        mode: "db",
        articles: prepare(stored.articles.filter((a) => !a.country && isGovTradeTitle(a.title, rules)), rules, hidden).sort(byNewest),
      };
    }
    return { mode: "sample", articles: await fetchGovPress(sampleGovPress, undefined, rules) };
  } catch (e) {
    console.warn("[news] 정부 보도자료 읽기 실패:", e instanceof Error ? e.message : e);
    return { mode: "db", articles: [] };
  }
}

/** 국내 무역 이슈 맨 앞에 "정부 발표" 분류를 붙인다. */
function withGov(groups: { issues: DomesticGroup[]; products: DomesticGroup[] }, gov: NewsArticle[]) {
  return { ...groups, issues: [{ key: "gov", label: GOV_CATEGORY, articles: gov }, ...groups.issues] };
}

async function loadDomestic(rules: NewsRules, hidden: Set<string>): Promise<DomesticResult> {
  const gov = await loadGov(rules, hidden);
  const result = await loadDomesticNews(rules, hidden);
  // 국내 뉴스가 샘플일 때만 샘플 보도자료를 섞는다 (실제 기사 사이에 가짜 보도자료가 끼지 않게)
  const govArticles = gov.mode === "sample" && result.mode !== "sample" ? [] : gov.articles;
  const grouped = withGov({ ...result, issues: mergePartnerDomestic(result.issues) }, govArticles);
  // 제목은 달라도 같은 사건(같은 무역 조치·같은 나라·3일 안)은 분류마다 하나만 (2026-12-07)
  const chem = [...rules.productWords, ...HOME_CHEMICAL_WORDS];
  const oneEach = (g: DomesticGroup) => ({ ...g, articles: dropSameEvent(g.articles, chem) });
  return { ...result, issues: grouped.issues.map(oneEach), products: grouped.products.map(oneEach) };
}

async function loadDomesticNews(rules: NewsRules, hidden: Set<string>): Promise<DomesticResult> {
  if (!NAVER_ENABLED) {
    // 국내 뉴스를 NewsData 한국어 기사(topic = "국내 기사")와 finlight 한국어 경제 뉴스로 보여 준다. 최근 30일, 최신순.
    const stored = await readOrEmpty("newsdata");
    const fin = await readArticles("finlight", VIEW_MAX_DAYS).catch((e) => {
      console.warn("[news] finlight 기사 읽기 실패:", e instanceof Error ? e.message : e);
      return { articles: [] as NewsArticle[], savedAt: undefined };
    });
    if ((await shouldShowStored("newsdata", stored)) || (await shouldShowStored("finlight", fin))) {
      const since = new Date(Date.now() - VIEW_MAX_DAYS * 24 * 60 * 60 * 1000).toISOString();
      const ko = [...stored.articles.filter((a) => a.topic === KO_TOPIC), ...fin.articles]
        .filter((a) => a.publishedAt >= since)
        .sort(byNewest);
      const savedAt = [stored.savedAt, fin.savedAt].filter(Boolean).sort().at(-1);
      return { mode: "db", ...groupDomestic(prepare(ko, rules, hidden), rules), savedAt };
    }
    const nd = await fetchDomesticFromNewsData(sampleNewsData, undefined, rules);
    const fl = await fetchDomesticFromFinlight(sampleFinlight, undefined, rules);
    const merge = (a: DomesticGroup[], b: DomesticGroup[]) => a.map((g, i) => ({ ...g, articles: [...g.articles, ...(b[i]?.articles ?? [])].sort(byNewest) }));
    return { mode: "sample", issues: merge(nd.issues, fl.issues), products: merge(nd.products, fl.products) };
  }
  const stored = await readOrEmpty("naver");
  if (await shouldShowStored("naver", stored)) {
    return { mode: "db", ...groupDomestic(prepare(stored.articles, rules, hidden), rules), savedAt: stored.savedAt };
  }
  return { mode: "sample", ...(await fetchDomestic(sampleNaverNews, rules)) };
}

/** 해외 정부 발표(미국 관보·USTR·EU). 수집 전이면 샘플, 읽기 실패면 빈 목록 (해외 뉴스는 그대로 보이게) */
async function loadForeignGov(rules: NewsRules, hidden: Set<string>): Promise<{ mode: "sample" | "db"; articles: NewsArticle[] }> {
  try {
    const stored = await readArticles("gov", VIEW_MAX_DAYS);
    if (await shouldShowStored("gov", stored)) {
      // 기관별로 빼는 제목(FOREIGN_GOV_DROP)은 규칙이 생기기 전에 저장된 발표도 화면에서 뺀다
      const kept = stored.articles.filter((a) => a.country && !isDroppedForeignGov(a.title, a.press));
      return { mode: "db", articles: prepare(kept, rules, hidden) };
    }
    const articles = await fetchForeignGovPress(sampleForeignGov, undefined, rules);
    return { mode: "sample", articles };
  } catch (e) {
    console.warn("[news] 해외 정부 발표 읽기 실패:", e instanceof Error ? e.message : e);
    return { mode: "db", articles: [] };
  }
}

async function loadOverseas(rules: NewsRules, hidden: Set<string>): Promise<ArticleListResult> {
  const news = await loadOverseasNews(rules, hidden);
  const gov = await loadForeignGov(rules, hidden);
  // 해외 뉴스가 샘플일 때만 샘플 정부 발표를 섞는다 (실제 기사 사이에 가짜가 끼지 않게)
  const govArticles = gov.mode === "sample" && news.mode !== "sample" ? [] : gov.articles;
  return { ...news, articles: [...news.articles, ...govArticles].sort(byNewest) };
}

async function loadOverseasNews(rules: NewsRules, hidden: Set<string>): Promise<ArticleListResult> {
  const stored = await readOrEmpty("newsdata");
  if (await shouldShowStored("newsdata", stored)) {
    const active = new Set(rules.activeProducts.map((p) => p.ko));
    const enTermsOf = (ko: string) => rules.activeProducts.find((p) => p.ko === ko)?.enTerms ?? [];
    // 예전에 저장된 학술지·주식 자동 기사 같은 "뉴스가 아닌 것"과, 꺼 둔 품목의 기사는 보여 주지 않는다.
    const articles = prepare(stored.articles.filter((a) => a.topic !== KO_TOPIC), rules, hidden) // 국내(한국어) 기사는 국내 칸에
      .filter((a) => !isNotNews(a.title, a.press, a.url))
      .filter((a) => keepTradeArticle(a.topic, a.title, rules)) // 해상 물류 규칙이 생기기 전에 저장된 기사도 거른다
      // 중국 원문 뉴스의 빼는 말(건강·펀드 홍보 등): 규칙이 생기기 전에 저장된 기사도 거른다
      .filter((a) => a.topic !== ZH_TOPIC || !ZH_EXCLUDE_WORDS.some((w) => a.title.includes(w)))
      .filter((a) => a.topic !== ZH_TOPIC || !isZhLocalSnowNews(a.title)) // 중국 지방 제설 작업 소식 (2026-12-11)
      .filter((a) => !a.product || active.has(a.product))
      // 품목 기사(주제 없음)는 제목에 품목 이름이나 시장 말이 있어야 한다 (요약에만 품목이 나온 수출 통제·투자 기사 빼기, 2026-12-07)
      .filter((a) => !a.product || !!a.topic || keepStoredProductArticle(a.title, enTermsOf(a.product)))
      // 거래국 무역은 규칙으로 거른 뒤에 관세·수출 통제 주제로 옮긴다 (먼저 옮기면 다른 주제 규칙으로 걸러져 빠진다)
      .map(showOverseasTopic)
      .sort(byNewest);
    // 제목은 달라도 같은 사건(같은 무역 조치·같은 나라 또는 같은 운하, 3일 안)은 주제·품목마다 하나만 (2026-12-07)
    const oneEach = dropSameEventByGroup(articles, [...rules.productWords, ...HOME_CHEMICAL_WORDS], (a) => `${a.topic ?? ""}|${a.product ?? ""}`);
    // 같은 기사가 두 분류로 저장돼 번역이 조금씩 다르면 하나로 맞춘다 (탭마다 제목이 달라 보이지 않게)
    return { mode: "db", articles: sameTitleKoPerUrl(oneEach), savedAt: stored.savedAt };
  }
  // 샘플 해외 기사에는 미리 적어 둔 샘플 번역을 붙인다.
  const articles = await fetchOverseas(sampleNewsData, undefined, rules);
  const ko = await sampleTranslator.translate(articles.map((a) => a.title));
  return { mode: "sample", articles: articles.map((a, i) => showOverseasTopic({ ...a, titleKo: ko[i] ?? undefined })) };
}

async function loadKotra(rules: NewsRules, hidden: Set<string>): Promise<ArticleListResult> {
  if (!KOTRA_ENABLED) return { mode: "db", articles: [] }; // KOTRA 를 꺼 두면 저장된 기사도 보여 주지 않는다
  const stored = await readOrEmpty("kotra");
  if (await shouldShowStored("kotra", stored)) {
    return { mode: "db", articles: prepare(stored.articles, rules, hidden).sort(byNewest), savedAt: stored.savedAt };
  }
  return { mode: "sample", articles: await fetchKotra(sampleKotraMarket, sampleKotraNews, rules) };
}

type RunRow = { source: string; started_at: string; success: boolean; note: string | null; error: string | null };

/** 출처별 마지막 수집 상태를 collection_runs 에서 읽는다. */
async function loadStatus(modes: Partial<Record<NewsArticle["source"], "sample" | "db">>): Promise<CollectionStatus[]> {
  // 켜 둔 출처만 보인다
  const sources = (["naver", "newsdata", "finlight", "gov", "kotra"] as NewsArticle["source"][]).filter(
    (s) => (s !== "naver" || NAVER_ENABLED) && (s !== "kotra" || KOTRA_ENABLED),
  );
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
  // 번역이 아직 안 된 해외 기사가 남아 있는 출처 (번역 실패를 "일부 실패"로 보일지 정할 때 쓴다.
  // 나중에 밀린 번역을 끝냈으면 다음 수집 전이라도 초록 불로 돌아오게)
  const untranslated = new Set<string>();
  try {
    const { data } = await createSupabaseAdminClient()
      .from("news_articles")
      .select("source")
      .eq("section", "해외")
      .in("source", ["newsdata", "gov"])
      .neq("topic", KO_TOPIC)
      .is("translated_title", null)
      .limit(200);
    for (const r of data ?? []) untranslated.add(r.source as string);
  } catch {
    // 못 읽으면 기록에 적힌 대로 보인다
    for (const s of ["newsdata", "gov"]) untranslated.add(s);
  }

  return sources.map((source): CollectionStatus => {
    const label = SOURCE_LABEL[source];
    const mine = rows.filter((r) => r.source === RUN_SOURCE[source]);
    const last = mine[0];
    if (!last) return { source, label, state: modes[source] === "sample" ? "sample" : "never" };
    if (last.note?.startsWith("API 키 없음")) return { source, label, state: "sample", at: last.started_at };
    // 기사는 받았지만 제목 번역이 실패했으면 "일부 실패"로 알린다 (예: Claude API 충전 금액 부족). 초록 점으로 보이면 직원이 모른다
    const translateFail = last.note?.match(/번역 실패: (.*)$/);
    if (last.success && translateFail && untranslated.has(source)) {
      return { source, label, state: "partial", at: last.started_at, message: friendlyError(translateFail[1]), lastSuccessAt: last.started_at };
    }
    if (last.success) return { source, label, state: "ok", at: last.started_at };
    const lastSuccess = mine.find((r) => r.success);
    // 실패했지만 기사를 일부라도 받았으면 "일부 실패" (이미 저장된 기사뿐이라 새로 저장이 0건이어도 받기는 된 것이다)
    const savedSome = /(가져온|새로 저장) [1-9]/.test(last.note ?? "");
    const recovers = !!lastSuccess && new Date(last.started_at).getTime() - new Date(lastSuccess.started_at).getTime() < RECOVER_HOURS * 3_600_000;
    return {
      source,
      label,
      state: savedSome ? "partial" : "failed",
      at: last.started_at,
      message: friendlyError(last.error ?? ""),
      lastSuccessAt: lastSuccess?.started_at,
      recovers,
    };
  });
}

/**
 * 뉴스에게 묻기에 넣을 해외·KOTRA 기사: 화면과 똑같이 거른 것 (숨긴 기사, 직원이 더한 제외어, 꺼 둔 품목,
 * 뉴스가 아닌 것, 해상 물류 규칙). 화면에서 뺀 기사가 AI 답의 근거로 나오지 않게 한다. 네이버 기사는 넣지 않는다.
 * 못 읽은 출처는 빈 목록으로 둔다.
 */
export async function loadArticlesForChat(): Promise<NewsArticle[]> {
  const [rules, hidden] = await Promise.all([loadRules(), hiddenLinks()]);
  const [overseas, kotra] = await Promise.all([settle(() => loadOverseas(rules, hidden)), settle(() => loadKotra(rules, hidden))]);
  return [...(overseas.ok ? overseas.data.articles : []), ...(kotra.ok ? kotra.data.articles : [])];
}

/**
 * 세 출처의 화면용 기사와 수집 상태, 지금 쓰는 품목 이름을 준비한다. 하나가 실패해도 나머지는 그대로 돌려준다.
 * userEmail: 로그인한 직원. 그 직원이 스크랩한 기사만 그 직원의 뉴스 탭에서 뺀다 (스크랩은 직원마다 따로, 2026-12-10).
 */
export async function loadNewsForScreen(userEmail: string) {
  // 네이버 약관(서버 보관 최대 21일): 예약 실행이 멈춰도 지켜지도록 화면을 열 때도 지난 기사를 지운다. (실패해도 화면은 연다)
  await deleteOldNaverArticles().catch((e) =>
    console.warn("[news] 21일 지난 네이버 기사 지우기 실패:", e instanceof Error ? e.message : e),
  );
  await deleteExpiredHiddenArticles().catch((e) =>
    console.warn("[news] 오래된 숨김 기록 지우기 실패:", e instanceof Error ? e.message : e),
  );
  const [rules, hidden, scrapped, homeRanking] = await Promise.all([loadRules(), hiddenLinks(), scrappedLinks(userEmail), loadHomeRanking()]);
  // 숨긴 기사와 내가 스크랩한 기사는 뉴스 탭·주요 소식에서 뺀다 (스크랩한 기사는 스크랩 탭에서만 본다. 2026-12-04 회사 의견)
  // 2026-12-12: 숨긴 기사만 빼고 한 번 읽은 뒤 스크랩한 기사를 나눈다. 뉴스 탭에는 예전처럼 스크랩한 기사가 빠지고,
  // 스크랩한 기사만 따로(scrapPool) 넘겨 스크랩 탭에서 원래 탭(관세·규제 등) 이름을 보인다. DB 를 읽는 횟수는 같다
  const [domestic, scrapDomestic] = splitDomestic(await settle(() => loadDomestic(rules, hidden)), scrapped);
  const [overseas, scrapOverseas] = splitList(await settle(() => loadOverseas(rules, hidden)), scrapped);
  const [kotra, scrapKotra] = splitList(await settle(() => loadKotra(rules, hidden)), scrapped);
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
    // 무역 이슈 탭의 "품목" 거르기: 품목마다 제목에서 찾을 말(한국어·영어 이름)과 HS 코드 (2026-12-07)
    productFilters: rules.activeProducts.map((p) => ({
      name: p.ko,
      words: [...new Set([p.ko, ...p.koTitleWords, ...p.enTerms])],
      hs: PRODUCT_HS[p.ko] ?? [],
    })),
    productWords: rules.productWords, // 브리핑에서 회사 품목 관련 기사인지 볼 때 쓴다
    hiddenCount: hidden.size,
    homeRanking, // 홈·주요 소식 AI 순위 (기사 주소, 1위부터. 비어 있으면 규칙 순서, 2026-12-07)
    now: Date.now(), // 화면을 만든 시각. 기간 계산 기준 (서버·브라우저 화면이 같게)
    // 내가 스크랩한 기사만 (스크랩 탭에서 원래 탭 이름을 보일 때 쓴다. 지금 읽는 기간 밖의 스크랩은 여기에 없다)
    scrapPool: { domestic: scrapDomestic, overseas: scrapOverseas, kotra: scrapKotra },
  };
}

/** 국내 결과를 [스크랩한 기사를 뺀 것, 스크랩한 기사만]으로 나눈다. 스크랩한 기사를 빼서 빈 묶음은 뺀다 (2026-12-12) */
function splitDomestic(o: Outcome<DomesticResult>, links: Set<string>): [Outcome<DomesticResult>, Outcome<DomesticResult>] {
  if (!o.ok) return [o, o];
  const part = (groups: DomesticGroup[], keep: boolean) =>
    groups
      .map((g) => ({ ...g, articles: g.articles.filter((a) => links.has(a.url) !== keep) }))
      .filter((g, i) => g.articles.length > 0 || (keep && groups[i].articles.length === 0));
  return [
    { ok: true, data: { ...o.data, issues: part(o.data.issues, true), products: part(o.data.products, true) } },
    { ok: true, data: { ...o.data, issues: part(o.data.issues, false), products: part(o.data.products, false) } },
  ];
}

/** 기사 목록 결과를 [스크랩한 기사를 뺀 것, 스크랩한 기사만]으로 나눈다 (2026-12-12) */
function splitList(o: Outcome<ArticleListResult>, links: Set<string>): [Outcome<ArticleListResult>, Outcome<ArticleListResult>] {
  if (!o.ok) return [o, o];
  return [
    { ok: true, data: { ...o.data, articles: o.data.articles.filter((a) => !links.has(a.url)) } },
    { ok: true, data: { ...o.data, articles: o.data.articles.filter((a) => links.has(a.url)) } },
  ];
}

/**
 * 홈 화면용(public.ts): 주요 소식에 쓰는 국내·해외 기사와 수집 상태만 읽는다. (2026-12-05)
 * 뉴스 화면(loadNewsForScreen)과 같은 규칙(숨김·꺼 둔 품목 제외)을 쓰되, 홈에 필요 없는 KOTRA 는 읽지 않고
 * 지난 기사 지우기도 하지 않는다(뉴스 화면과 예약 실행이 한다). 국내·해외를 동시에 읽어 홈이 빨리 뜨게 한다.
 */
export async function loadNewsForHome() {
  // 스크랩은 직원마다 따로라(2026-12-10) 모두가 함께 보는 홈·AI 순위에서는 빼지 않는다. 숨긴 기사만 뺀다
  const [rules, hidden, homeRanking] = await Promise.all([loadRules(), hiddenLinks(), loadHomeRanking()]);
  const excluded = hidden;
  const [domestic, overseas] = await Promise.all([
    settle(() => loadDomestic(rules, excluded)),
    settle(() => loadOverseas(rules, excluded)),
  ]);
  const status = await loadStatus({
    naver: domestic.ok ? domestic.data.mode : undefined,
    newsdata: overseas.ok ? overseas.data.mode : undefined,
  });
  return { domestic, overseas, status, productWords: rules.productWords, activeProducts: rules.activeProducts.map((p) => p.ko), homeRanking, now: Date.now() };
}
