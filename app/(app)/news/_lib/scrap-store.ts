// 이 파일은 뉴스 "스크랩" 표(news_scraps) 읽고 쓰기 역할을 한다. (서버 전용)
// 직원이 뉴스 화면에서 "스크랩"을 누른 기사를 모아 둔다. 모든 직원이 함께 보고, 직원이 뺄 때까지 남는다.
// 기사 표는 90일 뒤 지워지므로, 제목·언론사·날짜를 이 표에 따로 적어 둔다 (본문은 저장하지 않는다).
// 표가 아직 없으면(마이그레이션 반영 전) 빈 목록으로 보고, 뉴스 화면은 그대로 열린다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Scrap, ScrapSection } from "./scrap";

const SCRAPS = "news_scraps";
/** 스크랩 탭에 보여 줄 스크랩 수 (Supabase 가 한 번에 주는 최대치). 표에는 수와 상관없이 직원이 뺄 때까지 남는다 */
export const SCRAP_LIST_LIMIT = 1000;

type ScrapRow = {
  link: string;
  title: string;
  title_ko: string | null;
  press: string | null;
  source: string;
  section: ScrapSection;
  product: string | null;
  published_at: string | null;
  scrapped_at: string;
  scrapped_by: string;
};

function isMissingTable(error: { code?: string; message?: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

/** 스크랩 목록 (최근에 스크랩한 것부터). 표가 아직 없으면 ready: false */
export async function listScraps(): Promise<{ ready: boolean; scraps: Scrap[] }> {
  const { data, error } = await createSupabaseAdminClient()
    .from(SCRAPS)
    .select("link, title, title_ko, press, source, section, product, published_at, scrapped_at, scrapped_by")
    .order("scrapped_at", { ascending: false })
    .limit(SCRAP_LIST_LIMIT);
  if (error) {
    if (isMissingTable(error)) return { ready: false, scraps: [] };
    throw new Error(`스크랩 읽기 실패: ${error.message}`);
  }
  return {
    ready: true,
    scraps: ((data ?? []) as ScrapRow[]).map((r) => ({
      link: r.link,
      title: r.title,
      titleKo: r.title_ko ?? undefined,
      press: r.press ?? "",
      source: r.source,
      section: r.section,
      product: r.product ?? undefined,
      publishedAt: r.published_at ?? undefined,
      scrappedAt: r.scrapped_at,
      scrappedBy: r.scrapped_by,
    })),
  };
}

/**
 * 스크랩한 기사 주소 전체. 뉴스 탭(주요 소식 포함)에서 스크랩한 기사를 빼는 데 쓴다
 * (2026-12-04 회사 의견: 스크랩한 기사는 스크랩 탭에서만 관리). 표가 없거나 못 읽으면 빈 목록 (탭은 그대로 보인다)
 */
export async function scrappedLinks(): Promise<Set<string>> {
  const links = new Set<string>();
  const supabase = createSupabaseAdminClient();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(SCRAPS).select("link").range(from, from + 999);
    if (error) {
      if (!isMissingTable(error)) console.warn("[news] 스크랩 주소 읽기 실패:", error.message);
      return links;
    }
    for (const r of data ?? []) links.add(r.link as string);
    if ((data ?? []).length < 1000) return links;
  }
}

export async function addScrap(s: Omit<Scrap, "scrappedAt">): Promise<void> {
  const { error } = await createSupabaseAdminClient().from(SCRAPS).upsert(
    {
      link: s.link,
      title: s.title,
      title_ko: s.titleKo ?? null,
      press: s.press || null,
      source: s.source,
      section: s.section,
      product: s.product ?? null,
      published_at: s.publishedAt ?? null,
      scrapped_by: s.scrappedBy,
    },
    { onConflict: "link", ignoreDuplicates: true }, // 이미 누가 스크랩했으면 처음 스크랩한 사람·시각을 그대로 둔다
  );
  if (error) {
    if (isMissingTable(error)) throw new Error("스크랩 표가 아직 준비되지 않았습니다. 개발 담당자에게 알려 주세요.");
    throw new Error(`스크랩 실패: ${error.message}`);
  }
}

export async function removeScrap(link: string): Promise<void> {
  const { error } = await createSupabaseAdminClient().from(SCRAPS).delete().eq("link", link);
  if (error) throw new Error(`스크랩 빼기 실패: ${error.message}`);
}
