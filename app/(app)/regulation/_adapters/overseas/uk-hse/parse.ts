// 영국 HSE(hse.gov.uk) 화학물질 목록 화면 4개 읽기(2026-12-10, 99단계). 화면 글자(HTML)만 읽는다. 목록 파일(엑셀)은 받지 않는다.
//
// 화면 모양(2026-12-10 확인, 4개 같음):
// - 본문: <div class="… hse-page-contents" id="page-contents"> … </div> — 머리말·꼬리말·옆 칸(aside)·쿠키 안내는 이 밖에 있다.
// - 꼬리말 수정일: <section id="lastUpdated"> … Updated(:) <!-- #BeginDate format:IS1 -->2026-05-14<!-- #EndDate --> …
// - 본문 날짜(MCL 만): <dt>Published:</dt> <dd>17 February 2025</dd> <dt>Last updated:</dt> <dd>22 September 2025</dd>
// - 목록 파일 링크: <a href="…xlsx">이름</a> 와 크기 글자(".xlsx, 902KB", "Microsoft Excel, 180kb") — 링크는 따라가지 않고 글자만 지문에 들어간다.

import { decodeHtml, divBlock } from "../common";

export type HseListKey = "mcl" | "candidate" | "authorisation" | "restrictions";
export type HseList = { key: HseListKey; nameEn: string; nameKo: string; path: string };

export const HSE_HOST = "www.hse.gov.uk";
export const HSE_LISTS: readonly HseList[] = [
  { key: "mcl", nameEn: "GB MCL List", nameKo: "영국 법적 구속 분류 목록", path: "/chemical-classification/classification/mcl-list.htm" },
  { key: "candidate", nameEn: "UK REACH Candidate List", nameKo: "고위험 후보 물질 목록", path: "/reach/candidate-list.htm" },
  { key: "authorisation", nameEn: "UK REACH Authorisation List", nameKo: "허가 대상 물질 목록", path: "/reach/authorisation-list.htm" },
  { key: "restrictions", nameEn: "UK REACH Restrictions", nameKo: "제한 목록·제한 의향 등록부", path: "/reach/restrictions.htm" },
];
export const hseUrl = (l: Pick<HseList, "path">) => `https://${HSE_HOST}${l.path}`;

export type HsePage = {
  /** 꼬리말 "Updated" 날짜(YYYY-MM-DD). 없으면 null */
  footerDate: string | null;
  /** 본문 날짜 칸(MCL: Published·Last updated). 원문 글자 그대로 */
  bodyDates: { label: string; value: string }[];
  /** 본문(#page-contents) 글자: 태그를 빼고 공백·줄바꿈을 하나로 정리한 것. 지문은 이 글자로 만든다 */
  text: string;
  /** 본문 글 덩이(문단·목록 줄·제목·dt/dd 단위). 새로 생긴 글·빠진 글 비교와 "올해 날짜가 든 글"에 쓴다(지문에는 쓰지 않음) */
  blocks: string[];
  /** 본문의 목록 파일 링크 이름(크기 글자는 text 에 들어 있다) */
  docs: string[];
};

const MORE_ENTITIES: Record<string, string> = { rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", pound: "£", eacute: "é" };
const decode = (s: string) => decodeHtml(s.replace(/&([a-z]+);/gi, (m, n: string) => MORE_ENTITIES[n.toLowerCase()] ?? m));
/** 태그를 빼고 글자 참조를 풀고 공백·줄바꿈을 하나로 */
export const hseText = (html: string) =>
  decode(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

const BLOCK = /<\/?(?:p|li|h[1-6]|dt|dd|tr|div|ul|ol|dl|section|table|br)\b[^>]*>/gi;
/** 본문 HTML → 글 덩이(문단·목록 줄·제목 등 블록 경계에서 나누고 각 덩이는 공백을 하나로). 빈 덩이는 뺀다 */
export const hseBlocks = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(BLOCK, "\u0001")
    .split("\u0001")
    .map(hseText)
    .filter(Boolean);

/** 목록 화면 HTML → 꼬리말 날짜·본문 날짜·본문 글자·파일 링크 이름. 본문 칸이 없으면 null(화면 모양이 바뀜) */
export function parseHsePage(html: string): HsePage | null {
  const body = divBlock(html, /<div\b[^>]*\bid="page-contents"[^>]*>/i);
  if (!body) return null;
  const footer = html.match(/<section\b[^>]*id="lastUpdated"[\s\S]*?<\/section>/i)?.[0] ?? "";
  const footerDate = footer.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1] ?? null;
  const bodyDates = [...body.matchAll(/<dt>\s*([^<]*?)\s*:?\s*<\/dt>\s*<dd>\s*([^<]*?)\s*<\/dd>/gi)]
    .map((m) => ({ label: hseText(m[1]).replace(/:$/, "").trim(), value: hseText(m[2]) }))
    .filter((d) => /\b(19|20)\d{2}\b/.test(d.value));
  const docs = [...body.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .filter((m) => /\.(xlsx?|csv|ods|pdf|docx?)(?:$|[?#])/i.test(m[1]))
    .map((m) => hseText(m[2]))
    .filter(Boolean);
  return { footerDate, bodyDates, text: hseText(body), blocks: hseBlocks(body), docs: [...new Set(docs)] };
}
