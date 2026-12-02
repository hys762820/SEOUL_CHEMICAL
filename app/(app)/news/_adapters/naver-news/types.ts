// 이 파일은 네이버 뉴스 검색 연결의 "약속(인터페이스)" 역할을 한다.
// 샘플 구현과 실제 구현이 똑같은 모양의 결과를 돌려주도록 모양을 정해 둔다.
// 네이버가 준 원래 응답을 이 모양으로 바꾸는 함수도 여기에 있다.

import { cleanTitle } from "../../_lib/text";

/** 네이버 기사 한 건 (다듬은 뒤) */
export type NaverNewsItem = {
  title: string; // <b> 태그, &quot; 같은 기호를 지운 제목
  originalLink: string; // 언론사 원문 주소
  naverLink: string; // 네이버 뉴스 주소
  description: string; // 네이버가 준 요약문 (화면에는 쓰지 않는다)
  publishedAt: string; // 기사 시각 (ISO 문자열)
  press: string; // 언론사 (네이버가 이름을 주지 않아 원문 주소의 도메인으로 표시)
};

export type NaverNewsSearchOptions = {
  display?: number; // 몇 건 받을지 (최대 100)
  sort?: "date" | "sim"; // date: 최신순, sim: 정확도순
};

/** 네이버 뉴스 검색 연결이 해야 하는 일 */
export interface NaverNewsAdapter {
  /** "sample"이면 가짜 기사, "real"이면 실제 네이버 */
  readonly mode: "sample" | "real";
  search(query: string, options?: NaverNewsSearchOptions): Promise<NaverNewsItem[]>;
}

/** 네이버가 실제로 보내 주는 응답의 모양 */
export type NaverRawResponse = {
  items?: {
    title?: string;
    originallink?: string;
    link?: string;
    description?: string;
    pubDate?: string; // 예: "Mon, 30 Nov 2026 09:30:00 +0900"
  }[];
};

/** 원문 주소에서 "www."를 뺀 도메인을 언론사 자리에 쓴다. */
function pressFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** 네이버 원래 응답을 NaverNewsItem 목록으로 바꾼다. 네이버가 준 순서를 그대로 지킨다. */
export function parseNaverResponse(raw: NaverRawResponse): NaverNewsItem[] {
  return (raw.items ?? []).map((it) => {
    const originalLink = it.originallink || it.link || "";
    const date = new Date(it.pubDate ?? "");
    return {
      title: cleanTitle(it.title ?? ""),
      originalLink,
      naverLink: it.link ?? "",
      description: cleanTitle(it.description ?? ""),
      publishedAt: Number.isNaN(date.getTime()) ? "" : date.toISOString(),
      press: pressFromUrl(originalLink),
    };
  });
}
