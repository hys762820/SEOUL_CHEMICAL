// 이 파일은 NewsData.io(해외 뉴스)의 "샘플 구현" 역할을 한다.
// NEWSDATA_API_KEY 가 없을 때 쓰는 가짜 영어 기사 5건, 한국어 기사 2건(국내 뉴스 확인용), 중국어 기사 1건이다.
// 모든 기사, 언론사, 주소는 지어낸 것이다.

import { parseNewsDataResponse, type NewsDataAdapter, type NewsDataRawResponse } from "./types";

/** 지금부터 몇 시간 전인지를 NewsData 날짜 모양("YYYY-MM-DD HH:MM:SS", UTC)으로 만든다. */
function hoursAgoUtc(h: number): string {
  return new Date(Date.now() - h * 60 * 60 * 1000).toISOString().slice(0, 19).replace("T", " ");
}

function sampleResponse(): NewsDataRawResponse {
  return {
    status: "success",
    results: [
      {
        title: "[Sample] China tightens urea export curbs ahead of spring season",
        link: "https://sample-global-a.example.com/news/2001",
        source_name: "Sample Commodity Wire",
        pubDate: hoursAgoUtc(2),
      },
      {
        title: "[Sample] Caustic soda prices surge in Asia on tight supply",
        link: "https://sample-global-b.example.com/news/2002",
        source_name: "Sample Chemical Daily",
        pubDate: hoursAgoUtc(7),
      },
      {
        title: "[Sample] Soda ash producer announces maintenance halt at main plant",
        link: "https://sample-global-c.example.com/news/2003",
        source_name: "Sample Industry Times",
        pubDate: hoursAgoUtc(15),
      },
      {
        title: "[Sample] India imposes anti-dumping duty on phosphoric acid imports",
        link: "https://sample-global-d.example.com/news/2004",
        source_name: "Sample Trade Journal",
        pubDate: hoursAgoUtc(30),
      },
      {
        title: "[샘플] 중국산 PVC 수지 반덤핑 관세 부과…화학 원료 수입 영향",
        link: "https://sample-global-g.example.com/news/2007",
        source_name: "샘플일보",
        pubDate: hoursAgoUtc(3),
      },
      {
        title: "[샘플] 겨울 앞두고 염화칼슘 수급 점검…지자체 제설제 비축",
        link: "https://sample-global-h.example.com/news/2008",
        source_name: "샘플경제",
        pubDate: hoursAgoUtc(9),
      },
      {
        title: "[샘플] 尿素出口检验政策调整 企业关注后续配额",
        link: "https://sample-global-f.example.com/news/2006",
        source_name: "Sample China News",
        pubDate: hoursAgoUtc(5),
      },
      {
        title: "[Sample] Glycerin demand steady as buyers return after holidays",
        link: "https://sample-global-e.example.com/news/2005",
        source_name: "Sample Commodity Wire",
        pubDate: hoursAgoUtc(54),
      },
    ],
  };
}

/** 가짜 기사 5건 가운데 제목에 검색어(따옴표·OR·AND·괄호로 묶인 말 중 하나)가 들어간 것만 돌려준다. 한 쪽뿐이다. */
export const sampleNewsData: NewsDataAdapter = {
  mode: "sample",
  async search(query) {
    const terms = [...query.replace(/[()]/g, " ").matchAll(/"([^"]+)"|([^\s"]+)/g)]
      .map((m) => (m[1] ?? m[2]).toLowerCase())
      .filter((t) => t !== "or" && t !== "and");
    const page = parseNewsDataResponse(sampleResponse());
    return { items: page.items.filter((it) => terms.some((t) => it.title.toLowerCase().includes(t))) };
  },
};
