// 이 파일은 뉴스 기사 표(news_articles) 읽고 쓰기 역할을 한다.
// 서버에서 secret 키로만 표에 접근한다. 화면(브라우저) 코드에서 이 파일을 불러오면 안 된다.
//   - saveArticles: 새 기사를 저장한다. 같은 주소(link)가 이미 있으면 건너뛴다.
//   - deleteOldNaverArticles: 저장한 지 21일이 지난 네이버 기사를 지운다. (네이버 약관)
//   - readArticles: 화면에 보여 줄 최근 기사를 출처별로 읽는다.
//   - listUnjudged / saveJudgments: AI 판단(업무 관련 여부·이유, 번역 제목)을 채운다. (네이버 기사는 대상이 아니다)
//   - listStoryGroup / saveSameStory: AI 같은 기사 찾기 결과를 적는다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Importance } from "./importance";
import type { NewsArticle } from "./collect";
import { KO_TOPIC, productKoName, ZH_TOPIC } from "./keywords";
import { normalizeKoTitle } from "./text";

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
  // AI 판단 (마이그레이션 20261204050926 반영 전에는 없다)
  ai_relevant?: boolean | null;
  ai_reason?: string | null;
  ai_same_as?: string | null;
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
    // 번역 제목은 표기를 한 가지로 맞춰 보인다 (수에즈 운하, 뉴트리엔 등. text.ts normalizeKoTitle)
    titleKo:
      (r.source === "newsdata" || (r.source === "gov" && r.section === "해외")) && r.translated_title
        ? normalizeKoTitle(r.translated_title)
        : undefined,
    publishedAt: r.published_at ?? "",
    importance: r.importance,
    savedAt: r.fetched_at,
    // AI 판단: 네이버 기사는 AI 에 넣지 않으므로 늘 비어 있다
    aiNote: r.source !== "naver" && r.ai_relevant === false ? r.ai_reason || "업무 관련이 적은 기사" : undefined,
    aiSameAs: r.source !== "naver" ? r.ai_same_as || undefined : undefined,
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

// ───────── AI 판단 ─────────

/** AI 판단에 넣는 출처. 네이버는 약관상 AI 처리를 하면 안 되므로 절대 넣지 않는다. KOTRA 는 따로 "회사 관련" 접기가 있어 넣지 않는다 */
export type AiSource = "newsdata" | "gov" | "finlight";
const AI_SOURCES: AiSource[] = ["newsdata", "gov", "finlight"];

/** AI 판단을 기다리는 기사 한 줄 */
export type UnjudgedRow = { id: number; title: string; link: string; section: string; category: string; topic: string; translated_title: string | null };

/**
 * 아직 AI 판단(ai_relevant)이 없는 기사와, 번역 제목이 비어 있는 해외 기사를 최근 저장 순으로 읽는다. 같은 주소가 여러 줄이면(분류가 둘) 한 번만 돌려준다.
 * 최근 30일 기사만 본다 (오래된 기사는 화면 기본 기간 밖이라 비용을 쓰지 않는다).
 */
export async function listUnjudged(source: AiSource, limit = 80): Promise<{ rows: UnjudgedRow[]; idsByLink: Map<string, number[]> }> {
  if (!AI_SOURCES.includes(source)) throw new Error(`AI 판단에 넣을 수 없는 출처: ${source}`);
  const since = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const { data, error } = await createSupabaseAdminClient()
    .from(TABLE)
    .select("id, title, link, section, category, topic, translated_title")
    .eq("source", source)
    .is("ai_relevant", null)
    .or(`published_at.gte.${since},published_at.is.null`)
    .order("fetched_at", { ascending: false })
    .limit(limit * 2);
  if (error) throw new Error(`AI 판단할 기사 읽기 실패: ${error.message}`);
  // 판단은 끝났지만 번역 제목이 비어 있는 해외 기사도 다시 넣는다 (잘못된 번역을 지우면 다음 수집 때 다시 번역되게. 2026-12-04)
  let retranslate: UnjudgedRow[] = [];
  if (source === "newsdata" || source === "gov") {
    const { data: more, error: moreError } = await createSupabaseAdminClient()
      .from(TABLE)
      .select("id, title, link, section, category, topic, translated_title")
      .eq("source", source)
      .eq("section", "해외")
      .neq("topic", KO_TOPIC)
      .is("translated_title", null)
      .not("ai_relevant", "is", null)
      .or(`published_at.gte.${since},published_at.is.null`)
      .order("fetched_at", { ascending: false })
      .limit(limit);
    if (moreError) throw new Error(`다시 번역할 기사 읽기 실패: ${moreError.message}`);
    retranslate = (more ?? []) as UnjudgedRow[];
  }
  const idsByLink = new Map<string, number[]>();
  const rows: UnjudgedRow[] = [];
  for (const r of [...((data ?? []) as UnjudgedRow[]), ...retranslate]) {
    const ids = idsByLink.get(r.link);
    if (ids) {
      ids.push(r.id);
      continue;
    }
    if (rows.length >= limit) continue;
    idsByLink.set(r.link, [r.id]);
    rows.push(r);
  }
  return { rows, idsByLink };
}

/**
 * AI 판단을 저장하고 저장한 기사 수를 돌려준다. titleKo 가 있으면 번역 제목도 함께 적는다(해외 칸 기사만).
 * 네이버 줄은 조건으로 막는다 (DB 에도 check 가 있다).
 */
export async function saveJudgments(
  items: { ids: number[]; relevant: boolean; reason: string; titleKo?: string }[],
): Promise<number> {
  const supabase = createSupabaseAdminClient();
  let saved = 0;
  for (const it of items) {
    const { error } = await supabase
      .from(TABLE)
      .update({ ai_relevant: it.relevant, ai_reason: it.reason || null })
      .in("id", it.ids)
      .in("source", AI_SOURCES);
    if (error) throw new Error(`AI 판단 저장 실패: ${error.message}`);
    if (it.titleKo) {
      const { error: e2 } = await supabase
        .from(TABLE)
        .update({ translated_title: it.titleKo })
        .in("id", it.ids)
        .in("source", ["newsdata", "gov"])
        .eq("section", "해외");
      if (e2) throw new Error(`번역 저장 실패: ${e2.message}`);
    }
    saved++;
  }
  return saved;
}

/** AI 가 "관련 적음"으로 봐서 화면에서 빠진 기사 한 건 (품목·키워드 화면 "AI가 뺀 기사" 목록) */
export type AiExcludedArticle = { link: string; title: string; press: string; publishedAt: string; reason: string };

/** 직원이 "되돌리기"를 누른 기사에 남기는 이유 (다음 수집 때 AI 가 다시 판단하지 않는다: ai_relevant 가 채워져 있어서) */
export const AI_RESTORED_REASON = "직원이 되돌림";

/**
 * AI 가 "관련 적음"으로 본 기사를 기사 날짜 최신순으로 읽는다 (최근 days 일, 같은 주소는 한 번만). (2026-12-07)
 * AI_FILTER_MODE = "hide" 라 이 기사들은 뉴스 화면에 보이지 않는다. 필요한 기사가 잘못 빠졌는지 직원이 확인하고 되돌리게 한다.
 */
export async function listAiExcluded(days = 30, limit = 300): Promise<AiExcludedArticle[]> {
  const since = new Date(Date.now() - days * DAY_MS).toISOString();
  const { data, error } = await createSupabaseAdminClient()
    .from(TABLE)
    .select("link, title, translated_title, publisher, published_at, ai_reason")
    .eq("ai_relevant", false)
    .in("source", AI_SOURCES)
    .gte("published_at", since)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`AI가 뺀 기사 읽기 실패: ${error.message}`);
  const seen = new Set<string>();
  return (data ?? [])
    .filter((r) => (seen.has(r.link as string) ? false : (seen.add(r.link as string), true)))
    .map((r) => ({
      link: r.link as string,
      title: r.translated_title ? normalizeKoTitle(r.translated_title as string) : (r.title as string),
      press: (r.publisher as string | null) ?? "",
      publishedAt: (r.published_at as string | null) ?? "",
      reason: (r.ai_reason as string | null) || "업무 관련이 적은 기사",
    }));
}

/**
 * AI 판단을 "관련 있음"으로 되돌린다 (같은 주소의 줄 모두). 뉴스 화면에 다시 보인다. 되돌린 줄 수를 돌려준다.
 * 네이버 기사는 AI 판단 대상이 아니라 건드리지 않는다.
 */
export async function restoreAiJudgment(link: string): Promise<number> {
  const { data, error } = await createSupabaseAdminClient()
    .from(TABLE)
    .update({ ai_relevant: true, ai_reason: AI_RESTORED_REASON })
    .eq("link", link)
    .eq("ai_relevant", false)
    .in("source", AI_SOURCES)
    .select("id");
  if (error) throw new Error(`AI 판단 되돌리기 실패: ${error.message}`);
  return data?.length ?? 0;
}

/** 같은 기사 찾기를 하는 묶음: 화면에서 한 목록으로 보이는 기사끼리만 비교한다 */
export type StoryGroup = "해외" | "중국" | "국내";

export type StoryRow = { id: number; title: string; link: string; translated_title: string | null; ai_same_as: string | null; ai_dup_checked: boolean };

/** 같은 기사 찾기에 쓸 최근 14일 기사 (번호 순). 네이버·KOTRA 는 읽지 않는다 */
export async function listStoryGroup(group: StoryGroup, zhTopic: string): Promise<StoryRow[]> {
  const since = new Date(Date.now() - 14 * DAY_MS).toISOString();
  let query = createSupabaseAdminClient()
    .from(TABLE)
    .select("id, title, link, translated_title, ai_same_as, ai_dup_checked")
    .or(`published_at.gte.${since},published_at.is.null`)
    .order("id", { ascending: true })
    .limit(1000);
  if (group === "해외") query = query.in("source", ["newsdata", "gov"]).eq("section", "해외").neq("topic", zhTopic);
  else if (group === "중국") query = query.eq("source", "newsdata").eq("topic", zhTopic);
  else query = query.in("source", AI_SOURCES).eq("section", "국내");
  const { data, error } = await query;
  if (error) throw new Error(`같은 기사 찾기용 기사 읽기 실패: ${error.message}`);
  return (data ?? []) as StoryRow[];
}

/** 같은 기사 찾기 결과를 적는다: sameAs 가 있으면 그 주소를, 그리고 찾기를 마친 표시를 남긴다 */
export async function saveSameStory(checkedIds: number[], same: { id: number; sameAsLink: string }[]): Promise<void> {
  const supabase = createSupabaseAdminClient();
  for (const s of same) {
    const { error } = await supabase.from(TABLE).update({ ai_same_as: s.sameAsLink }).eq("id", s.id).in("source", AI_SOURCES);
    if (error) throw new Error(`같은 기사 저장 실패: ${error.message}`);
  }
  for (let i = 0; i < checkedIds.length; i += 200) {
    const { error } = await supabase
      .from(TABLE)
      .update({ ai_dup_checked: true })
      .in("id", checkedIds.slice(i, i + 200))
      .in("source", AI_SOURCES);
    if (error) throw new Error(`같은 기사 찾기 표시 실패: ${error.message}`);
  }
}

// ───────── 홈 "알아둘 소식" AI 순위 (news_home_picks, 2026-12-07) ─────────

const HOME_PICKS = "news_home_picks";

/** 홈 순위를 통째로 새것으로 바꾼다. 빈 목록이면 지우기만 한다 (화면은 규칙 순서로 보인다) */
export async function saveHomePicks(rows: { link: string; rank: number; reason: string }[]): Promise<void> {
  const db = createSupabaseAdminClient();
  const { error: delError } = await db.from(HOME_PICKS).delete().gte("rank", 1);
  if (delError) throw new Error(`홈 순위 지우기 실패: ${delError.message}`);
  if (rows.length === 0) return;
  const pickedAt = new Date().toISOString();
  const { error } = await db.from(HOME_PICKS).insert(rows.map((r) => ({ ...r, picked_at: pickedAt })));
  if (error) throw new Error(`홈 순위 저장 실패: ${error.message}`);
}

/** 홈 순위의 기사 주소를 1위부터 차례로. 못 읽으면 빈 목록 (화면은 규칙 순서로 보인다) */
export async function loadHomeRanking(): Promise<string[]> {
  try {
    const { data, error } = await createSupabaseAdminClient().from(HOME_PICKS).select("link, rank").order("rank").limit(50);
    if (error) throw error;
    return (data ?? []).map((r) => r.link as string);
  } catch (e) {
    console.warn("[news] 홈 순위 읽기 실패:", e instanceof Error ? e.message : e);
    return [];
  }
}
