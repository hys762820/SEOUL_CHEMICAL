// 이 파일은 KOTRA 해외시장뉴스 연결의 "약속(인터페이스)" 역할을 한다.
// 공공데이터포털 "대한무역투자진흥공사_해외시장뉴스"(데이터 번호 15034831)의 응답을 같은 모양으로 맞춘다.
// 응답 칸 이름은 2026-11-30 실제 응답으로 확인했다:
//   newsTitl(제목), natn(나라), othbcDt(게시일), kotraNewsUrl(주소), indstCl(산업 분류), infoCl(정보 분류)

import { cleanTitle } from "../../_lib/text";

/** 해외시장뉴스 한 건 (다듬은 뒤) */
export type KotraMarketItem = {
  title: string;
  country: string;
  publishedAt: string; // ISO 문자열
  link: string;
  industry: string; // 산업 분류. 예: "농림수산식품,화학"
  infoType: string; // 정보 분류. 예: "경제·무역", "통상·규제", "트렌드"
};

export type KotraMarketPage = { items: KotraMarketItem[]; totalCount: number };

/** KOTRA 해외시장뉴스 연결이 해야 하는 일 */
export interface KotraMarketAdapter {
  /** "sample"이면 가짜 기사, "real"이면 실제 공공데이터포털 */
  readonly mode: "sample" | "real";
  /** 한 나라의 기간(YYYYMMDD~YYYYMMDD) 안 기사를 한 쪽(최대 100건)씩 불러온다. */
  listByCountry(country: string, fromYmd: string, toYmd: string, pageNo: number): Promise<KotraMarketPage>;
  /**
   * 모든 나라에서 제목에 이 말(예: "요소")이 들어간 기간 안 기사를 최대 100건 불러온다.
   * 공공데이터포털의 search2 가 제목 검색이다. (2026-12-01 실제 응답으로 확인. 품목명·HS코드 칸은 비어 있어 쓸 수 없음)
   */
  searchTitle(word: string, fromYmd: string, toYmd: string): Promise<KotraMarketPage>;
}

type RawItem = {
  newsTitl?: string;
  natn?: string;
  othbcDt?: string;
  kotraNewsUrl?: string;
  indstCl?: string;
  infoCl?: string;
};

export type KotraMarketRawResponse = {
  response?: {
    header?: { resultCode?: string; resultMsg?: string };
    body?: { itemList?: { item?: RawItem | RawItem[] } | ""; totalCnt?: number | string };
  };
};

/** "2026-11-30" 을 서울 시간 기준 ISO 문자열로 바꾼다. */
function dateToIso(value: string): string {
  const m = value.match(/(\d{4})\D?(\d{2})\D?(\d{2})/);
  if (!m) return "";
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T09:00:00+09:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function parseKotraMarketResponse(raw: KotraMarketRawResponse): KotraMarketPage {
  const header = raw.response?.header;
  if (header?.resultCode && header.resultCode !== "00") {
    throw new Error(`KOTRA 해외시장뉴스 응답 오류 (${header.resultCode} ${header.resultMsg ?? ""})`.trim());
  }
  const list = raw.response?.body?.itemList;
  const inner = list ? list.item : undefined;
  const rows = !inner ? [] : Array.isArray(inner) ? inner : [inner];
  const items = rows.map((r) => ({
    title: cleanTitle(r.newsTitl ?? ""),
    country: (r.natn ?? "").trim(),
    publishedAt: dateToIso(r.othbcDt ?? ""),
    link: r.kotraNewsUrl ?? "",
    industry: (r.indstCl ?? "").trim(),
    infoType: (r.infoCl ?? "").trim(),
  }));
  return { items, totalCount: Number(raw.response?.body?.totalCnt ?? items.length) || 0 };
}
