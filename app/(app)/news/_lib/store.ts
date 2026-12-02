// 이 파일은 뉴스 기사 표(news_articles) 읽고 쓰기 역할을 한다.
// 서버에서 secret 키로만 표에 접근한다. 화면(브라우저) 코드에서 이 파일을 불러오면 안 된다.
//   - saveArticles: 새 기사를 저장한다. 같은 주소(link)가 이미 있으면 건너뛴다.
//   - deleteOldNaverArticles: 저장한 지 21일이 지난 네이버 기사를 지운다. (네이버 약관)
//   - readArticles: 화면에 보여 줄 최근 기사를 출처별로 읽는다.
//   - listUntranslatedOverseas / saveTranslations: 해외 기사 제목 번역을 채운다. (네이버 기사는 대상이 아니다)

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Importance } from "./importance";
import type { NewsArticle } from "./collect";
import { KO_TOPIC, productKoName, ZH_TOPIC } from "./keywords";

const TABLE = "news_articles";
const DAY_MS = 24 * 60 * 60 * 1000;

/** 네이버 기사 서버 보관 최대 일수 (네이버 약관) */
export const NAVER_RETENTION_DAYS = 21;

type Source = NewsArticle["source"];

const SECTION: Record<Source, "국내" | "해외" | "KOTRA"> = {
  naver: "국내",
  newsdata: "해외",
  kotra: "KOTRA",
  gov: "국내", // 정부 보도자료는 국내 무역 이슈 칸에 보인다
  finlight: "국내", // 한국어 경제 뉴스는 국내 칸에 보인다
};

/** 국내 칸 기사인지 (category 에 무역 이슈 분류 또는 품목 이름을 넣는 출처) */
function isDomesticSource(source: Source): boolean {
  return source === "naver" || source === "gov" || source === "finlight";
}

/** 표의 한 줄 모양 */
type ArticleRow = {
  id: number;
  section: string;
  source: Source;
  category: string; // 국내: 무역 이슈 분류 또는 품목, 해외: 품목, KOTRA: 산업 분류 ('' 이면 없음)
  title: string;
  link: string;
  publisher: string | null;
  country: string | null;
  published_at: string | null;
  importance: Importance;
  topic: string; // 무역 이슈 주제 ('' 이면 없음)
  translated_title: string | null;
  fetched_at: string;
};

/** 기사를 표의 한 줄 모양으로 바꾼다. 네이버 기사는 번역 제목을 넣지 않는다. */
function toRow(a: NewsArticle, fetchedAt: string) {
  // NewsData 한국어 기사(국내 뉴스, topic = "국내 기사")는 네이버 기사처럼 국내 칸에 두고 분류·품목 이름을 category 에 넣는다
  const domesticNewsData = a.source === "newsdata" && a.topic === KO_TOPIC;
  return {
    // 해외 정부 발표(정부 보도자료 중 나라가 있는 것)는 해외 칸에 둔다
    section: domesticNewsData ? "국내" : a.source === "gov" && a.country ? "해외" : SECTION[a.source],
    source: a.source,
    // 국내: 무역 이슈 분류 또는 품목 이름, 해외: 품목 이름, KOTRA: 산업 분류
    category: (isDomesticSource(a.source) || domesticNewsData ? a.category : a.source === "newsdata" ? a.product : a.industry) ?? "",
    title: a.title,
    link: a.url,
    publisher: a.press || null,
    country: a.country ?? null,
    published_at: a.publishedAt || null,
    importance: a.importance,
    topic: a.topic ?? "",
    translated_title: null,
    fetched_at: fetchedAt,
  };
}

/** 표의 한 줄을 화면용 기사 모양으로 바꾼다. */
function fromRow(r: ArticleRow): NewsArticle {
  return {
    source: r.source,
    title: r.title,
    url: r.link,
    press: r.publisher ?? "",
    country: r.country ?? undefined,
    // 국내 기사(네이버, 또는 NewsData 한국어 기사)는 category 에 무역 이슈 분류 또는 품목 이름이 있다
    category: isDomesticSource(r.source) || r.topic === KO_TOPIC ? r.category || undefined : undefined,
    // 해외 기사는 품목 검색으로 찾은 것(category = 품목)과 무역 이슈 주제로 찾은 것(topic 이 있음)이 있다.
    // 예전에는 해외 품목을 영어 이름(urea)으로 저장했으므로 한글 이름으로 바꿔 보여 준다.
    // 중국 원문 뉴스(topic = "중국 원문")는 주제가 있어도 품목(category)을 함께 갖는다.
    product: r.source === "newsdata" && r.category && (!r.topic || r.topic === ZH_TOPIC) ? productKoName(r.category) : undefined,
    topic: r.topic || undefined,
    industry: r.source === "kotra" ? r.category || undefined : undefined,
    // 번역 제목: 해외 기사, 해외 정부 발표(영어)
    titleKo: r.source === "newsdata" || (r.source === "gov" && r.section === "해외") ? (r.translated_title ?? undefined) : undefined,
    publishedAt: r.published_at ?? "",
    importance: r.importance,
    savedAt: r.fetched_at,
  };
}

/**
 * 기사를 저장하고, 새로 저장된 건수를 돌려준다.
 * 같은 주소(link)와 같은 분류(category)가 이미 표에 있으면 건너뛴다.
 * (한 기사가 품목 뉴스와 무역 이슈에 함께 걸리면 두 줄로 저장된다.) 넘겨준 순서대로 저장하므로
 * 네이버 기사는 네이버가 준 순서가 그대로 id 순서로 남는다.
 * fetchedAt 은 한 번의 실행에서 모두 같은 값을 쓴다.
 */
export async function saveArticles(articles: NewsArticle[], fetchedAt: string): Promise<number> {
  const seen = new Set<string>();
  const rows = articles
    .filter((a) => a.url)
    .map((a) => toRow(a, fetchedAt))
    .filter((r) => {
      const key = `${r.link}
${r.category}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (rows.length === 0) return 0;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .upsert(rows, { onConflict: "link,category", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`기사 저장 실패: ${error.message}`);
  return data?.length ?? 0;
}

/** 해외·KOTRA·정부 보도자료를 DB에 남겨 두는 일수. 이보다 오래 저장된 기사는 지운다. (Supabase 무료 용량을 지키기 위해) */
export const OTHER_RETENTION_DAYS = 90;

/** 저장한 지 90일이 지난 해외(NewsData)·KOTRA·정부 보도자료를 지우고, 지운 건수를 돌려준다. */
export async function deleteOldArticles(source: "newsdata" | "kotra" | "gov" | "finlight"): Promise<number> {
  const cutoff = new Date(Date.now() - OTHER_RETENTION_DAYS * DAY_MS).toISOString();
  const { data, error } = await createSupabaseAdminClient()
    .from(TABLE)
    .delete()
    .eq("source", source)
    .lt("fetched_at", cutoff)
    .select("id");
  if (error) throw new Error(`${OTHER_RETENTION_DAYS}일 지난 기사 삭제 실패: ${error.message}`);
  return data?.length ?? 0;
}

/** 저장한 지 21일이 지난 네이버 기사를 지우고, 지운 건수를 돌려준다. */
export async function deleteOldNaverArticles(): Promise<number> {
  const cutoff = new Date(Date.now() - NAVER_RETENTION_DAYS * DAY_MS).toISOString();
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .delete()
    .eq("source", "naver")
    .lt("fetched_at", cutoff)
    .select("id");
  if (error) throw new Error(`21일 지난 네이버 기사 삭제 실패: ${error.message}`);
  return data?.length ?? 0;
}

/** 이 출처에서 저장한 가장 최근 기사 날짜 (ISO). 없으면 undefined. finlight 를 지난번 이후 것만 받을 때 쓴다 */
export async function latestPublishedAt(source: Source): Promise<string | undefined> {
  const { data, error } = await createSupabaseAdminClient()
    .from(TABLE)
    .select("published_at")
    .eq("source", source)
    .not("published_at", "is", null)
    .order("published_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`최근 기사 날짜 읽기 실패: ${error.message}`);
  return (data?.[0]?.published_at as string | undefined) ?? undefined;
}

/**
 * 아직 번역 제목이 없는 해외 기사를 최근 저장 순으로 읽는다. source 가 "newsdata" 면 해외 뉴스, "gov" 면 해외 정부 발표(영어).
 * 네이버·KOTRA·finlight·국내 정부 보도자료, NewsData 한국어 기사는 읽지 않는다 (section = '해외' 인 줄만).
 */
export async function listUntranslatedOverseas(limit = 80, source: "newsdata" | "gov" = "newsdata"): Promise<{ id: number; title: string }[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("id, title")
    .eq("source", source)
    .eq("section", "해외")
    .neq("topic", KO_TOPIC) // 국내(한국어) 기사는 번역하지 않는다
    .is("translated_title", null)
    .order("fetched_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`번역할 기사 읽기 실패: ${error.message}`);
  return (data ?? []) as { id: number; title: string }[];
}

/** 번역 제목을 저장하고 저장한 건수를 돌려준다. 해외 칸의 NewsData·정부 발표 줄만 고친다(네이버 줄은 조건으로 막는다). */
export async function saveTranslations(items: { id: number; titleKo: string }[]): Promise<number> {
  const supabase = createSupabaseAdminClient();
  let saved = 0;
  for (const it of items) {
    const { error } = await supabase
      .from(TABLE)
      .update({ translated_title: it.titleKo })
      .eq("id", it.id)
      .in("source", ["newsdata", "gov"])
      .eq("section", "해외");
    if (error) throw new Error(`번역 저장 실패: ${error.message}`);
    saved++;
  }
  return saved;
}

export type StoredArticles = { articles: NewsArticle[]; savedAt?: string };

/**
 * 화면에 보여 줄 기사를 출처별로 읽는다.
 * 순서: 최근에 저장한 묶음이 먼저, 같은 묶음 안에서는 저장한 순서(id) 그대로.
 * 네이버 기사는 지우기 전이라도 저장한 지 21일이 지난 것은 읽지 않는다.
 */
/** 한 번에 읽는 줄 수 (Supabase 가 한 번에 돌려주는 최대치) */
const PAGE_ROWS = 1000;
/** 한 출처에서 최대 몇 줄까지 읽을지 (화면이 너무 무거워지지 않게) */
const MAX_ROWS = 5000;

/**
 * 화면에 보여 줄 기사를 출처별로 읽는다.
 *   - 네이버: 저장한 지 21일 안의 기사만 (지우기 전이라도 21일이 지난 것은 읽지 않는다)
 *   - 해외·KOTRA: 기사 날짜가 최근 displayDays 일 안인 것만 (날짜를 모르는 기사는 포함). 화면 설명 "최근 30일"과 맞춘다
 * 순서: 최근에 저장한 묶음이 먼저, 같은 묶음 안에서는 저장한 순서(id) 그대로.
 * Supabase 는 한 번에 1000줄까지만 주므로 1000줄씩 나눠 읽는다. (최대 5000줄)
 */
export async function readArticles(source: Source, displayDays?: number): Promise<StoredArticles> {
  const supabase = createSupabaseAdminClient();
  const rows: ArticleRow[] = [];

  for (let from = 0; from < MAX_ROWS; from += PAGE_ROWS) {
    let query = supabase
      .from(TABLE)
      .select("*")
      .eq("source", source)
      .order("fetched_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE_ROWS - 1);

    if (source === "naver") {
      query = query.gte("fetched_at", new Date(Date.now() - NAVER_RETENTION_DAYS * DAY_MS).toISOString());
    } else if (displayDays) {
      const since = new Date(Date.now() - displayDays * DAY_MS).toISOString();
      query = query.or(`published_at.gte.${since},published_at.is.null`);
    }

    const { data, error } = await query;
    if (error) throw new Error(`기사 읽기 실패: ${error.message}`);
    const page = (data ?? []) as ArticleRow[];
    rows.push(...page);
    if (page.length < PAGE_ROWS) break;
  }

  return { articles: rows.map(fromRow), savedAt: rows[0]?.fetched_at };
}
