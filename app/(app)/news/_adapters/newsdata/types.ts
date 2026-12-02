// 이 파일은 NewsData.io(해외 뉴스) 연결의 "약속(인터페이스)" 역할을 한다.
// 샘플 구현과 실제 구현이 똑같은 모양의 결과를 돌려주도록 모양을 정해 둔다.
// NewsData가 준 원래 응답을 이 모양으로 바꾸는 함수도 여기에 있다.

import { cleanTitle } from "../../_lib/text";

/** 해외 기사 한 건 (다듬은 뒤). 영어 원문 그대로이며, 번역은 수집 뒤 따로 한다. */
export type NewsDataItem = {
  title: string;
  description: string; // 기사 요약 (관련 있는 기사인지 확인할 때만 쓰고 화면에는 보이지 않는다)
  link: string;
  sourceName: string; // 언론사 이름
  publishedAt: string; // 기사 시각 (ISO 문자열)
};

/** 검색 한 번(한 쪽)의 결과 */
export type NewsDataPage = {
  items: NewsDataItem[];
  nextPage?: string; // 다음 쪽 번호표. 없으면 마지막 쪽
};

/** NewsData.io 연결이 해야 하는 일 */
export interface NewsDataAdapter {
  /** "sample"이면 가짜 기사, "real"이면 실제 NewsData.io */
  readonly mode: "sample" | "real";
  /**
   * 제목이나 본문에 검색어가 들어간 최근 48시간 영어 기사를 찾는다. (무료 요금제 기준)
   * query 예: `"caustic soda" OR "sodium hydroxide"` (100자 이하). page 는 앞 결과의 nextPage.
   */
  /**
   * inTitle 이면 제목에서만 찾는다 (NewsData 의 qInTitle). 아니면 제목·본문에서 찾는다 (q).
   * language 는 기사 언어 (기본 "en" 영어, 중국 원문은 "zh", 국내 뉴스는 "ko").
   */
  search(query: string, page?: string, options?: { inTitle?: boolean; language?: "en" | "zh" | "ko" }): Promise<NewsDataPage>;
}

/** NewsData.io 가 실제로 보내 주는 응답의 모양 */
export type NewsDataRawResponse = {
  status?: string; // "success" 또는 "error"
  nextPage?: string | null;
  results?:
    | {
        title?: string | null;
        description?: string | null;
        link?: string | null;
        source_name?: string | null;
        pubDate?: string | null; // UTC, 예: "2026-11-30 03:15:00"
      }[]
    | { message?: string }; // 오류일 때는 results 자리에 오류 내용이 온다
};

/** "2026-11-30 03:15:00" (UTC) 를 ISO 문자열로 바꾼다. */
function utcToIso(value: string): string {
  const d = new Date(value.trim().replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? "" : "Z"));
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

/** NewsData 원래 응답을 NewsDataPage 로 바꾼다. */
export function parseNewsDataResponse(raw: NewsDataRawResponse): NewsDataPage {
  if (!Array.isArray(raw.results)) return { items: [] };
  return {
    items: raw.results.map((r) => ({
      title: cleanTitle(r.title ?? ""),
      description: cleanTitle(r.description ?? ""),
      link: r.link ?? "",
      sourceName: r.source_name ?? "",
      publishedAt: utcToIso(r.pubDate ?? ""),
    })),
    nextPage: raw.nextPage ?? undefined,
  };
}
