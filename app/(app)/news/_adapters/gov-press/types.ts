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
      // http:// 는 https:// 로 (2026-12-07: 재정경제부 http 주소는 https 로 넘어가면서 기사 경로를 잃고 첫 화면으로 간다)
      link: tagText(b, "link").replace(/&amp;/g, "&").replace(/^http:\/\//i, "https://"),
      ministry,
      publishedAt: govDateToIso(tagText(b, "pubDate")),
    }))
    .filter((it) => it.title && /^https?:\/\//.test(it.link));
}

// ───────── 관세청 보도자료 주소 고치기 (2026-12-07) ─────────
// 관세청 RSS 가 주는 주소(selectNttInfo.do?mi=2891&nttSn=…)는 열면 "유효하지 않은 요청입니다."가 뜬다.
// 관세청 사이트가 게시물을 열 때 게시판 번호(bbsId)와 게시물마다 다른 확인 값(nttSnUrl)을 요구하게 바뀌었기 때문이다.
// 확인 값은 보도자료 목록 화면에만 있어서, 수집할 때 목록 1~3쪽(30건, RSS 20건보다 넉넉히)을 읽어 짝지어 붙인다.

/** 관세청 보도자료 게시판 */
export const CUSTOMS_MI = "2891";
export const CUSTOMS_BBS_ID = "1362";
/** 확인 값을 찾으러 읽는 목록 쪽 수 (한 쪽 10건) */
export const CUSTOMS_LIST_PAGES = 3;

/** 관세청 보도자료 목록 화면의 주소 (currPage: 쪽 번호) */
export function customsListUrl(page = 1): string {
  return `https://www.customs.go.kr/kcs/na/ntt/selectNttList.do?mi=${CUSTOMS_MI}&bbsId=${CUSTOMS_BBS_ID}&currPage=${page}`;
}

/** 목록 화면 HTML 에서 게시물 번호 → 확인 값 짝을 읽는다 */
export function parseCustomsTokens(html: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of html.matchAll(/data-mi="(\d+)"\s+data-bbs="(\d+)"\s+data-id="(\d+)"\s+data-url="([0-9a-f]+)"/g)) {
    if (m[2] === CUSTOMS_BBS_ID) map.set(m[3], m[4]);
  }
  return map;
}

/** RSS 주소에서 게시물 번호(nttSn)를 꺼낸다 (관세청 주소가 아니면 null) */
export function customsNttSn(link: string): string | null {
  if (!/customs\.go\.kr/.test(link)) return null;
  return link.match(/[?&]nttSn=(\d+)/)?.[1] ?? null;
}

/** 실제로 열리는 관세청 보도자료 주소 */
export function customsViewUrl(nttSn: string, token: string): string {
  return `https://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?mi=${CUSTOMS_MI}&bbsId=${CUSTOMS_BBS_ID}&nttSn=${nttSn}&nttSnUrl=${token}`;
}

/**
 * 관세청 보도자료 주소를 열리는 주소로 바꾼다. 확인 값을 못 찾으면 보도자료 목록 화면 주소로 둔다
 * (열리지 않는 주소보다 목록에서 제목으로 찾는 편이 낫다).
 */
export function fixCustomsLink(link: string, tokens: Map<string, string>): string {
  const sn = customsNttSn(link);
  if (!sn) return link;
  const token = tokens.get(sn);
  return token ? customsViewUrl(sn, token) : customsListUrl(1);
}

