// 이 파일은 뉴스 기사 표(news_articles) 읽고 쓰기 역할을 한다.
// 서버에서 secret 키로만 표에 접근한다. 화면(브라우저) 코드에서 이 파일을 불러오면 안 된다.
//   - saveArticles: 새 기사를 저장한다. 같은 주소(link)가 이미 있으면 건너뛴다.
//   - deleteOldNaverArticles: 저장한 지 21일이 지난 네이버 기사를 지운다. (네이버 약관)
//   - readArticles: 화면에 보여 줄 최근 기사를 출처별로 읽는다.
//   - listUntranslatedOverseas / saveTranslations: 해외 기사 제목 번역을 채운다. (네이버 기사는 대상이 아니다)

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Importance } from "./importance";
import type { NewsArticle } from "./collect";
import { productKoName } from "./keywords";

const TABLE = "news_articles";
const DAY_MS = 24 * 60 * 60 * 1000;

/** 네이버 기사 서버 보관 최대 일수 (네이버 약관) */
export const NAVER_RETENTION_DAYS = 21;

type Source = NewsArticle["source"];

const SECTION: Record<Source, "국내" | "해외" | "KOTRA"> = {
  naver: "국내",
  newsdata: "해외",
  kotra: "KOTRA",
};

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
  return {
    section: SECTION[a.source],
    source: a.source,
    // 국내: 무역 이슈 분류 또는 품목 이름, 해외: 품목 이름, KOTRA: 산업 분류
    category: (a.source === "naver" ? a.category : a.source === "newsdata" ? a.product : a.industry) ?? "",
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
    category: r.source === "naver" ? r.category || undefined : undefined,
    // 해외 기사는 품목 검색으로 찾은 것(category = 품목)과 무역 이슈 주제로 찾은 것(topic 이 있음)이 있다.
    // 예전에는 해외 품목을 영어 이름(urea)으로 저장했으므로 한글 이름으로 바꿔 보여 준다.
    product: r.source === "newsdata" && r.category && !r.topic ? productKoName(r.category) : undefined,
    topic: r.topic || undefined,
    industry: r.source === "kotra" ? r.category || undefined : undefined,
    titleKo: r.source === "newsdata" ? (r.translated_title ?? undefined) : undefined,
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

/** 해외·KOTRA 기사를 DB에 남겨 두는 일수. 이보다 오래 저장된 기사는 지운다. (Supabase 무료 용량을 지키기 위해) */
export const OTHER_RETENTION_DAYS = 90;

/** 저장한 지 90일이 지난 해외(NewsData)·KOTRA 기사를 지우고, 지운 건수를 돌려준다. */
export async function deleteOldArticles(source: "newsdata" | "kotra"): Promise<number> {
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

/** 아직 번역 제목이 없는 해외(NewsData) 기사를 최근 저장 순으로 읽는다. 네이버·KOTRA 기사는 읽지 않는다. */
export async function listUntranslatedOverseas(limit = 80): Promise<{ id: number; title: string }[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from(TABLE)
    .select("id, title")
    .eq("source", "newsdata")
    .is("translated_title", null)
    .order("fetched_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`번역할 기사 읽기 실패: ${error.message}`);
  return (data ?? []) as { id: number; title: string }[];
}

/** 번역 제목을 저장하고 저장한 건수를 돌려준다. 해외 기사 줄만 고친다(네이버 줄은 조건으로 막는다). */
export async function saveTranslations(items: { id: number; titleKo: string }[]): Promise<number> {
  const supabase = createSupabaseAdminClient();
  let saved = 0;
  for (const it of items) {
    const { error } = await supabase
      .from(TABLE)
      .update({ translated_title: it.titleKo })
      .eq("id", it.id)
      .eq("source", "newsdata");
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
export async function readArticles(source: Source, limit = 1000): Promise<StoredArticles> {
  const supabase = createSupabaseAdminClient();
  let query = supabase
    .from(TABLE)
    .select("*")
    .eq("source", source)
    .order("fetched_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(limit);

  if (source === "naver") {
    query = query.gte("fetched_at", new Date(Date.now() - NAVER_RETENTION_DAYS * DAY_MS).toISOString());
  }

  const { data, error } = await query;
  if (error) throw new Error(`기사 읽기 실패: ${error.message}`);
  const rows = (data ?? []) as ArticleRow[];
  return { articles: rows.map(fromRow), savedAt: rows[0]?.fetched_at };
}
