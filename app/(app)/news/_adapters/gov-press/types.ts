// 이 파일은 정부 보도자료 연결의 "약속(인터페이스)" 역할을 한다.
// 샘플 구현과 실제 구현이 똑같은 모양의 결과를 돌려주도록 모양을 정해 두고,
// 부처 RSS(기사 목록 XML)를 이 모양으로 바꾸는 함수도 여기에 둔다.
// 정부 보도자료는 공공누리 제1유형(출처를 표시하면 상업적 이용 가능)이다. 화면에 부처 이름과 원문 링크를 꼭 보여 준다.

import { cleanTitle } from "../../_lib/text";

/** 받아 오는 부처 RSS 하나 */
export type GovFeed = {
  ministry: string; // 화면에 보일 부처 이름 (예: "산업통상부")
  url: string;
  method: "GET" | "POST"; // 산업통상부 RSS 는 POST 로만 준다 (GET 은 405, 2026-12-02 확인)
};

/** 보도자료 한 건 (다듬은 뒤) */
export type GovPressItem = {
  title: string;
  link: string;
  ministry: string;
  publishedAt: string; // ISO 문자열. 읽을 수 없으면 ""
};

/** 정부 보도자료 연결이 해야 하는 일 */
export interface GovPressAdapter {
  /** "sample"이면 가짜 보도자료, "real"이면 실제 부처 RSS */
  readonly mode: "sample" | "real";
  /** 받아 올 부처 RSS 목록 */
  readonly feeds: GovFeed[];
  /** 부처 RSS 하나의 최신 보도자료를 받는다. (부처마다 최근 10~40건) */
  listLatest(feed: GovFeed): Promise<GovPressItem[]>;
}

/** RSS 의 <tag> 안 글자를 꺼낸다. <![CDATA[ ... ]]> 로 싸여 있어도 된다. 없으면 "" */
function tagText(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))\\s*</${tag}>`, "i"));
  return (m?.[1] ?? m?.[2] ?? "").trim();
}

/**
 * 부처 RSS 날짜를 ISO 문자열로 바꾼다.
 *   - "2026-12-02" (산업통상부: 날짜만 옴 → 서울 오전 9시로 둔다)
 *   - "2026-12-02 10:34:21.0" (재정경제부·관세청: 서울 시간)
 *   - "Tue, 02 Dec 2026 10:34:21 +0900" (보통 RSS 모양)
 */
export function govDateToIso(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  const date = m
    ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4] ?? "09"}:${m[5] ?? "00"}:${m[6] ?? "00"}+09:00`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

/** 부처 RSS(XML 글자)를 보도자료 목록으로 바꾼다. 제목이나 주소가 없는 줄은 뺀다. */
export function parseGovRss(xml: string, ministry: string): GovPressItem[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  return blocks
    .map((b) => ({
      title: cleanTitle(tagText(b, "title")),
      link: tagText(b, "link").replace(/&amp;/g, "&"),
      ministry,
      publishedAt: govDateToIso(tagText(b, "pubDate")),
    }))
    .filter((it) => it.title && /^https?:\/\//.test(it.link));
}
