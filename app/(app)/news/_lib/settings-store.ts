// 이 파일은 뉴스 설정 표 읽고 쓰기 역할을 한다. (서버 전용)
//   - news_product_overrides: 품목 켜고 끄기, 품목별로 더한 검색어·제외어
//   - news_exclude_words: 모든 기사에 공통으로 더한 제외어 (국내 / 해외)
//   - news_hidden_articles: 직원이 숨긴 기사
// 표를 못 읽으면(아직 반영 전 등) 기본 규칙으로 동작하고, 화면은 그대로 열린다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normalizeKoTitle } from "./text";
import { applyNewsSettings, buildRules, DEFAULT_RULES, type ExtraExcludeWord, type NewsRules, type ProductOverride } from "./rules";
import { loadEnvNewsSettings } from "./env-settings";

const OVERRIDES = "news_product_overrides";
const EXCLUDES = "news_exclude_words";
const HIDDEN = "news_hidden_articles";

/** 품목 설정에서 더할 수 있는 말의 종류 */
export type ProductTermKind = "extraEnTerms" | "extraKoQueries" | "extraKoExclude";

type OverrideRow = {
  product: string;
  enabled: boolean | null;
  extra_en_terms: string[] | null;
  extra_ko_queries: string[] | null;
  extra_ko_exclude: string[] | null;
};

function toOverride(r: OverrideRow): ProductOverride {
  return {
    product: r.product,
    enabled: r.enabled,
    extraEnTerms: r.extra_en_terms ?? [],
    extraKoQueries: r.extra_ko_queries ?? [],
    extraKoExclude: r.extra_ko_exclude ?? [],
  };
}

export async function loadOverrides(): Promise<ProductOverride[]> {
  const { data, error } = await createSupabaseAdminClient().from(OVERRIDES).select("*");
  if (error) throw new Error(`품목 설정 읽기 실패: ${error.message}`);
  return ((data ?? []) as OverrideRow[]).map(toOverride);
}

export async function loadExtraExcludes(): Promise<ExtraExcludeWord[]> {
  const { data, error } = await createSupabaseAdminClient().from(EXCLUDES).select("id, scope, word").order("id");
  if (error) throw new Error(`제외어 읽기 실패: ${error.message}`);
  return (data ?? []) as ExtraExcludeWord[];
}

/** 실제로 쓸 규칙 (기본 + 화면 설정). 설정 표를 못 읽으면 기본 규칙. */
export async function loadRules(): Promise<NewsRules> {
  let rules: NewsRules;
  try {
    const [overrides, extras] = await Promise.all([loadOverrides(), loadExtraExcludes()]);
    rules = buildRules(overrides, extras);
  } catch (e) {
    console.warn("[news] 설정을 읽지 못해 기본 규칙을 씁니다:", e instanceof Error ? e.message : e);
    rules = DEFAULT_RULES;
  }
  // 환경설정(톱니바퀴) 뉴스 탭에서 바꾼 품목 값으로 덮는다. 못 읽으면 위 규칙을 그대로 쓴다. (2026-12-10 민지 요청)
  try {
    const env = await loadEnvNewsSettings();
    return env ? applyNewsSettings(rules, env) : rules;
  } catch (e) {
    console.warn("[news] 환경설정 뉴스 값을 읽지 못해 뉴스 규칙을 그대로 씁니다:", e instanceof Error ? e.message : e);
    return rules;
  }
}

/** 품목 한 줄을 읽어 고친 뒤 저장한다. */
/**
 * 품목 한 줄을 읽어 고친 뒤 저장한다.
 * 두 사람이 같은 품목을 동시에 고쳐도 한쪽 변경이 사라지지 않게, 읽은 뒤 바뀌었으면 다시 읽어서 최대 3번 시도한다.
 * (읽을 때의 updated_at 이 그대로일 때만 저장한다)
 */
async function updateOverride(product: string, by: string, change: (o: ProductOverride) => ProductOverride) {
  const supabase = createSupabaseAdminClient();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await supabase.from(OVERRIDES).select("*").eq("product", product).maybeSingle();
    if (error) throw new Error(`품목 설정 읽기 실패: ${error.message}`);
    const current: ProductOverride = data
      ? toOverride(data as OverrideRow)
      : { product, enabled: null, extraEnTerms: [], extraKoQueries: [], extraKoExclude: [] };
    const next = change(current);
    const values = {
      enabled: next.enabled,
      extra_en_terms: next.extraEnTerms,
      extra_ko_queries: next.extraKoQueries,
      extra_ko_exclude: next.extraKoExclude,
      updated_at: new Date().toISOString(),
      updated_by: by,
    };

    if (!data) {
      // 처음 고치는 품목: 그사이 다른 사람이 먼저 만들었으면 다시 읽어서 시도
      const { data: inserted, error: insertError } = await supabase
        .from(OVERRIDES)
        .upsert({ product, ...values }, { onConflict: "product", ignoreDuplicates: true })
        .select("product");
      if (insertError) throw new Error(`품목 설정 저장 실패: ${insertError.message}`);
      if ((inserted ?? []).length > 0) return;
      continue;
    }

    const { data: updated, error: updateError } = await supabase
      .from(OVERRIDES)
      .update(values)
      .eq("product", product)
      .eq("updated_at", (data as { updated_at: string }).updated_at)
      .select("product");
    if (updateError) throw new Error(`품목 설정 저장 실패: ${updateError.message}`);
    if ((updated ?? []).length > 0) return;
    // 읽은 뒤 다른 사람이 고쳤다: 다시 읽어서 시도
  }
  throw new Error("다른 사람이 같은 품목을 동시에 고치고 있습니다. 잠시 뒤 다시 시도해 주세요.");
}

/** 직원이 직접 더한 품목을 만든다 (처음부터 사용, 해외 검색어·국내 검색어 함께) */
export async function addCustomProduct(product: string, enTerm: string, koWord: string, by: string) {
  await updateOverride(product, by, (o) => ({
    ...o,
    enabled: true,
    extraEnTerms: [...new Set([...o.extraEnTerms, enTerm])],
    extraKoQueries: [...new Set([...o.extraKoQueries, koWord])],
  }));
}

/** 직원이 직접 더한 품목을 지운다 (기본 품목은 지우지 않는다. 호출하는 쪽에서 확인) */
export async function deleteCustomProduct(product: string) {
  const { error } = await createSupabaseAdminClient().from(OVERRIDES).delete().eq("product", product);
  if (error) throw new Error(`품목 지우기 실패: ${error.message}`);
}

export async function setProductEnabled(product: string, enabled: boolean, by: string) {
  await updateOverride(product, by, (o) => ({ ...o, enabled }));
}

export async function addProductTerm(product: string, kind: ProductTermKind, value: string, by: string) {
  await updateOverride(product, by, (o) => ({ ...o, [kind]: [...new Set([...o[kind], value])] }));
}

export async function removeProductTerm(product: string, kind: ProductTermKind, value: string, by: string) {
  await updateOverride(product, by, (o) => ({ ...o, [kind]: o[kind].filter((v) => v !== value) }));
}


export async function addExcludeWord(scope: "domestic" | "overseas", word: string, by: string) {
  const { error } = await createSupabaseAdminClient()
    .from(EXCLUDES)
    .upsert({ scope, word, created_by: by }, { onConflict: "scope,word", ignoreDuplicates: true });
  if (error) throw new Error(`제외어 저장 실패: ${error.message}`);
}

export async function removeExcludeWord(id: number) {
  const { error } = await createSupabaseAdminClient().from(EXCLUDES).delete().eq("id", id);
  if (error) throw new Error(`제외어 삭제 실패: ${error.message}`);
}

// ───────── 숨긴 기사 ─────────

export type HiddenArticle = { link: string; title: string; hiddenAt: string; hiddenBy: string | null };

export async function listHiddenArticles(): Promise<HiddenArticle[]> {
  const { data, error } = await createSupabaseAdminClient()
    .from(HIDDEN)
    .select("link, title, hidden_at, hidden_by")
    .order("hidden_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`숨긴 기사 읽기 실패: ${error.message}`);
  // 해외 기사는 숨길 때 원문(영어·중국어) 제목이 저장돼 있다. 아직 기사가 남아 있고 번역 제목이 있으면 그걸 보인다 (2026-12-05)
  const ko = new Map<string, string>();
  const links = (data ?? []).map((r) => r.link as string);
  for (let i = 0; i < links.length; i += 100) {
    const { data: rows } = await createSupabaseAdminClient()
      .from("news_articles")
      .select("link, translated_title")
      .in("link", links.slice(i, i + 100))
      .neq("source", "naver") // 네이버 기사는 번역하지 않는다 (번역 제목이 늘 비어 있지만 한 번 더 막는다)
      .not("translated_title", "is", null);
    for (const r of rows ?? []) ko.set(r.link as string, normalizeKoTitle(r.translated_title as string));
  }
  return (data ?? []).map((r) => ({
    link: r.link as string,
    title: ko.get(r.link as string) ?? (r.title as string),
    hiddenAt: r.hidden_at as string,
    hiddenBy: (r.hidden_by as string | null) ?? null,
  }));
}

/** 숨긴 기사 주소 모음 (전부, 1000건씩 나눠 읽기). 못 읽으면 빈 모음 (숨김 없이 보여 준다). */
export async function hiddenLinks(): Promise<Set<string>> {
  try {
    const links = new Set<string>();
    const supabase = createSupabaseAdminClient();
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await supabase.from(HIDDEN).select("link").order("link").range(from, from + 999);
      if (error) throw new Error(`숨긴 기사 읽기 실패: ${error.message}`);
      for (const r of data ?? []) links.add(r.link as string);
      if ((data ?? []).length < 1000) break;
    }
    return links;
  } catch (e) {
    console.warn("[news] 숨긴 기사를 읽지 못했습니다:", e instanceof Error ? e.message : e);
    return new Set();
  }
}

export async function hideArticle(link: string, title: string, by: string) {
  const { error } = await createSupabaseAdminClient()
    .from(HIDDEN)
    .upsert({ link, title, hidden_by: by, hidden_at: new Date().toISOString() });
  if (error) throw new Error(`기사 숨기기 실패: ${error.message}`);
}

/** 숨긴 기사 기록을 이만큼 지나면, 기사 자체가 지워진 경우 함께 지운다 (네이버 약관: 서버 보관 최대 21일) */
const HIDDEN_KEEP_DAYS = 21;

/**
 * 오래된 숨김 기록 정리: 숨긴 지 21일이 지났고 그 기사가 이미 기사 표에서 지워졌으면 숨김 기록도 지운다.
 * 숨김 기록에는 기사 제목·주소가 들어 있어, 네이버 기사(21일 뒤 지워짐)의 제목이 숨김 표에 계속 남지 않게 하기 위해서다.
 * 해외·KOTRA 기사는 90일 동안 기사 표에 남으므로 그동안 숨김도 유지된다. 지운 건수를 돌려준다.
 */
export async function deleteExpiredHiddenArticles(): Promise<number> {
  const supabase = createSupabaseAdminClient();
  const cutoff = new Date(Date.now() - HIDDEN_KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase.from(HIDDEN).select("link").lt("hidden_at", cutoff).limit(1000);
  if (error) throw new Error(`오래된 숨김 기록 읽기 실패: ${error.message}`);
  const old = (data ?? []).map((r) => r.link as string);
  let deleted = 0;
  for (let i = 0; i < old.length; i += 100) {
    const chunk = old.slice(i, i + 100);
    const { data: alive, error: readError } = await supabase.from("news_articles").select("link").in("link", chunk);
    if (readError) throw new Error(`기사 표 확인 실패: ${readError.message}`);
    const aliveSet = new Set((alive ?? []).map((r) => r.link as string));
    const gone = chunk.filter((l) => !aliveSet.has(l));
    if (gone.length === 0) continue;
    const { error: delError } = await supabase.from(HIDDEN).delete().in("link", gone).lt("hidden_at", cutoff);
    if (delError) throw new Error(`오래된 숨김 기록 삭제 실패: ${delError.message}`);
    deleted += gone.length;
  }
  return deleted;
}

export async function unhideArticle(link: string) {
  const { error } = await createSupabaseAdminClient().from(HIDDEN).delete().eq("link", link);
  if (error) throw new Error(`숨김 되돌리기 실패: ${error.message}`);
}
