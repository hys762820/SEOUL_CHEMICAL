// 이 파일은 KOTRA 단신속보뉴스 연결의 "약속(인터페이스)" 역할을 한다.
// 샘플 구현과 실제 구현이 똑같은 모양의 결과를 돌려주도록 모양을 정해 둔다.
// 공공데이터포털이 준 원래 응답을 이 모양으로 바꾸는 함수도 여기에 있다.

import { cleanTitle } from "../../_lib/text";

/** KOTRA 소식 한 건 (다듬은 뒤) */
export type KotraNewsItem = {
  title: string; // nttSj. &middot; 같은 기호를 글자로 바꾼 제목
  country: string; // nat (나라)
  publishedAt: string; // othbcDt (공개일). ISO 문자열
  link: string; // kotraNewsUrl
};

export type KotraPage = {
  items: KotraNewsItem[];
  totalCount: number; // 전체 건수 (다음 쪽이 있는지 판단할 때 쓴다)
};

/** KOTRA 단신속보뉴스 연결이 해야 하는 일 */
export interface KotraNewsAdapter {
  /** "sample"이면 가짜 기사, "real"이면 실제 공공데이터포털 */
  readonly mode: "sample" | "real";
  /**
   * 한 나라의 최신 소식 100건을 최신순으로 불러온다.
   * 전체 목록은 나라별로 묶여 와서(라오스·태국이 먼저) 앞쪽만 읽으면 중국·인도 소식이 빠진다.
   * 그래서 제목 앞의 "[중국]" 같은 나라 표시로 검색한다. (2026-12-01 실제 응답으로 확인)
   */
  listLatestByCountry(country: string): Promise<KotraPage>;
}

type RawItem = {
  nttSj?: string;
  nat?: string;
  othbcDt?: string;
  kotraNewsUrl?: string;
};

/**
 * 공공데이터포털이 보내 주는 응답의 모양.
 * KOTRA 단신속보뉴스는 기사 목록을 itemList.item 에, 전체 건수를 totalCnt 에 담는다. (2026-11-30 실제 응답으로 확인)
 * 다른 공공데이터 서비스에서 흔한 items.item, totalCount 모양도 함께 받아 준다.
 */
type ItemContainer = { item?: RawItem | RawItem[] } | RawItem[] | "";

export type KotraRawResponse = {
  response?: {
    header?: { resultCode?: string; resultMsg?: string };
    body?: {
      itemList?: ItemContainer;
      items?: ItemContainer;
      totalCnt?: number | string;
      totalCount?: number | string;
    };
  };
};

/** "2026-11-30", "20261130", "2026.11.30 10:00" 같은 날짜를 서울 시간 기준 ISO 문자열로 바꾼다. */
function kotraDateToIso(value: string): string {
  const m = value.match(/(\d{4})\D?(\d{2})\D?(\d{2})(?:\D+(\d{2}):?(\d{2}))?/);
  if (!m) return "";
  const [, y, mo, d, hh = "00", mi = "00"] = m;
  const date = new Date(`${y}-${mo}-${d}T${hh}:${mi}:00+09:00`);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

/** 응답 안에서 기사 목록을 꺼낸다. 한 건이면 배열이 아니라 하나만 오는 경우도 있다. */
function extractItems(raw: KotraRawResponse): RawItem[] {
  const body = raw.response?.body;
  const items = body?.itemList || body?.items;
  if (!items) return [];
  if (Array.isArray(items)) return items;
  const inner = items.item;
  if (!inner) return [];
  return Array.isArray(inner) ? inner : [inner];
}

/** 공공데이터포털 원래 응답을 KotraPage 로 바꾼다. 결과 코드가 정상이 아니면 오류를 낸다. */
export function parseKotraResponse(raw: KotraRawResponse): KotraPage {
  const header = raw.response?.header;
  if (header?.resultCode && header.resultCode !== "00" && header.resultCode !== "0") {
    throw new Error(`KOTRA 응답 오류 (${header.resultCode} ${header.resultMsg ?? ""})`.trim());
  }
  const items = extractItems(raw).map((it) => ({
    title: cleanTitle(it.nttSj ?? ""),
    country: (it.nat ?? "").trim(),
    publishedAt: kotraDateToIso(it.othbcDt ?? ""),
    link: it.kotraNewsUrl ?? "",
  }));
  const body = raw.response?.body;
  const totalCount = Number(body?.totalCnt ?? body?.totalCount ?? items.length) || 0;
  return { items, totalCount };
}
