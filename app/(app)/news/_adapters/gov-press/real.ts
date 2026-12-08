// 이 파일은 정부 보도자료의 "실제 구현" 역할을 한다.
// 산업통상부·재정경제부·관세청이 공개한 보도자료 RSS(기사 목록)를 받는다. 키가 필요 없다.
// 주소는 2026-12-02 에 실제로 받아 확인했다. 부처가 주소를 바꾸면 여기 FEEDS 만 고치면 된다.
//   - 산업통상부: POST 로만 준다. 최근 10건
//   - 재정경제부(예전 기획재정부): 예전 주소(moef.go.kr)는 mofe.go.kr 로 옮겨 감. 최근 40건
//   - 관세청: 브라우저 이름(User-Agent)이 없으면 400 오류. 최근 20건
// 저작권: 세 부처 모두 공공누리 제1유형 (출처 표시하면 상업적 이용 가능)

import { CUSTOMS_LIST_PAGES, customsListUrl, fixCustomsLink, parseCustomsTokens, parseGovRss, type GovFeed, type GovPressAdapter, type GovPressItem } from "./types";

export const GOV_FEEDS: GovFeed[] = [
  { ministry: "산업통상부", url: "https://www.motir.go.kr/kor/article/ATCL3f49a5a8c/rss", method: "POST" },
  { ministry: "재정경제부", url: "https://mofe.go.kr/com/detailRssTagService.do?bbsId=MOSFBBS_000000000028", method: "GET" },
  { ministry: "관세청", url: "https://www.customs.go.kr/kcs/selectBoardRss.do?mi=2891&bbsId=1362", method: "GET" },
];

const TRIES = 2;
const UA = "Mozilla/5.0 (news-dashboard)";

/**
 * 관세청 RSS 주소는 열리지 않아(2026-12-07 "유효하지 않은 요청입니다.") 보도자료 목록 1~3쪽에서 게시물마다의 확인 값을 읽어 붙인다.
 * 목록을 못 읽으면 보도자료 목록 화면 주소로 둔다 (types.ts 의 fixCustomsLink).
 */
async function withCustomsLinks(items: GovPressItem[]): Promise<GovPressItem[]> {
  const tokens = new Map<string, string>();
  for (let page = 1; page <= CUSTOMS_LIST_PAGES; page++) {
    try {
      const res = await fetch(customsListUrl(page), {
        headers: { "User-Agent": UA },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) break;
      const found = parseCustomsTokens(await res.text());
      if (found.size === 0) break;
      for (const [sn, token] of found) tokens.set(sn, token);
    } catch {
      break; // 목록을 못 읽어도 보도자료는 받는다 (주소만 목록 화면으로)
    }
  }
  return items.map((it) => ({ ...it, link: fixCustomsLink(it.link, tokens) }));
}

export function createRealGovPress(): GovPressAdapter {
  return {
    mode: "real",
    feeds: GOV_FEEDS,
    async listLatest(feed) {
      let lastError = "";
      for (let attempt = 1; attempt <= TRIES; attempt++) {
        try {
          const res = await fetch(feed.url, {
            method: feed.method,
            headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml" },
            cache: "no-store",
            redirect: "follow",
            signal: AbortSignal.timeout(15_000),
          });
          const text = await res.text();
          if (!res.ok) {
            lastError = `응답 ${res.status}`;
          } else if (!/<rss[\s>]|<channel[\s>]/i.test(text)) {
            lastError = "기사 목록(RSS) 모양이 아님 (부처가 주소를 바꿨을 수 있음)";
          } else {
            const items = parseGovRss(text, feed.ministry);
            return feed.ministry === "관세청" ? await withCustomsLinks(items) : items;
          }
        } catch (e) {
          lastError = e instanceof Error ? e.message : String(e);
        }
        if (attempt < TRIES) await new Promise((r) => setTimeout(r, 1000));
      }
      throw new Error(`${feed.ministry} 보도자료 받지 못함: ${lastError}`);
    },
  };
}
