// 이 파일은 스크랩 기사 모양(타입)과, 기사를 국내·해외·중국·KOTRA 로 나누는 규칙 역할을 한다.
// DB 를 부르지 않아 화면 코드와 테스트에서도 쓴다. DB 읽고 쓰기는 scrap-store.ts.

import type { NewsArticle } from "./collect";
import { KO_TOPIC, ZH_TOPIC } from "./keywords";

export type ScrapSection = "국내" | "해외" | "중국" | "KOTRA";

export type Scrap = {
  link: string;
  title: string;
  titleKo?: string;
  press: string;
  source: string;
  section: ScrapSection;
  product?: string;
  publishedAt?: string;
  scrappedAt: string;
  scrappedBy: string;
};

/** 기사가 화면의 어느 쪽 기사인지 (스크랩 목록에서 국내·해외·중국·KOTRA 로 나눠 보여 준다) */
export function scrapSection(a: Pick<NewsArticle, "source" | "topic" | "country">): ScrapSection {
  if (a.source === "kotra") return "KOTRA";
  if (a.topic === ZH_TOPIC) return "중국";
  if (a.source === "naver" || a.source === "finlight" || a.topic === KO_TOPIC || (a.source === "gov" && !a.country)) return "국내";
  return "해외";
}
