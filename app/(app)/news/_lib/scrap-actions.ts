"use server";

// 이 파일은 뉴스 화면의 "스크랩" 버튼이 부르는 서버 동작 역할을 한다.
// 모든 동작은 로그인과 허용 목록을 먼저 확인한다. 스크랩은 직원마다 따로라, 스크랩·빼기는 로그인한 직원 본인 것에만 적용된다 (2026-12-10).

import { requireAllowedUser } from "@/lib/auth/session";
import type { NewsArticle } from "./collect";
import { scrapSection } from "./scrap";
import { addScrap, removeScrap } from "./scrap-store";
import type { ActionResult } from "./settings-actions";

/** 스크랩할 수 있는 출처. 네이버 기사는 약관(서버 보관 최대 21일) 때문에 스크랩하지 않는다. */
const SCRAP_SOURCES: NewsArticle["source"][] = ["newsdata", "finlight", "gov", "kotra"];
const MAX_TEXT = 500;

export type ScrapInput = Pick<NewsArticle, "title" | "titleKo" | "press" | "source" | "topic" | "country" | "product" | "publishedAt"> & {
  link: string;
};

function clip(value: string | undefined): string | undefined {
  const v = value?.replace(/\s+/g, " ").trim();
  return v ? v.slice(0, MAX_TEXT) : undefined;
}

export async function scrapArticleAction(input: ScrapInput): Promise<ActionResult> {
  const user = await requireAllowedUser();
  if (!/^https?:\/\//.test(input.link ?? "")) return { ok: false, message: "잘못된 기사 주소입니다." };
  if (!SCRAP_SOURCES.includes(input.source)) return { ok: false, message: "이 기사는 스크랩할 수 없습니다." };
  const title = clip(input.title);
  if (!title) return { ok: false, message: "제목이 없는 기사는 스크랩할 수 없습니다." };
  const published = input.publishedAt && Number.isFinite(new Date(input.publishedAt).getTime()) ? input.publishedAt : undefined;
  try {
    await addScrap({
      link: input.link,
      title,
      titleKo: clip(input.titleKo),
      press: clip(input.press) ?? "",
      source: input.source,
      section: scrapSection(input),
      product: clip(input.product),
      publishedAt: published,
      scrappedBy: user.email,
    });
    return { ok: true, message: "스크랩했습니다. ‘스크랩’ 탭에서 볼 수 있습니다." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export async function unscrapArticleAction(link: string): Promise<ActionResult> {
  const user = await requireAllowedUser();
  if (!/^https?:\/\//.test(link ?? "")) return { ok: false, message: "잘못된 기사 주소입니다." };
  try {
    await removeScrap(link, user.email);
    return { ok: true, message: "스크랩에서 뺐습니다." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
