// 이 파일은 해외 무역 이슈 수집 자동 테스트 역할을 한다.
// 실제 NewsData 대신 가짜 응답을 넣어, 주제별 거르기(화학·비료 관련만, 뉴스가 아닌 것 빼기)를 확인한다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import type { NewsDataAdapter, NewsDataItem } from "../_adapters/newsdata";
import { fetchOverseasTrade } from "../_lib/collect";

function item(title: string, description = ""): NewsDataItem {
  return { title, description, link: `https://example.com/${encodeURIComponent(title)}`, sourceName: "Example News", publishedAt: "2026-11-30T00:00:00.000Z" };
}

/** 검색어마다 정해 둔 기사를 돌려주는 가짜 NewsData */
function fakeNewsData(byQuery: (query: string) => NewsDataItem[]): NewsDataAdapter {
  return { mode: "real", async search(query) { return { items: byQuery(query) }; } };
}

describe("해외 무역 이슈", () => {
  it("수출 통제는 화학·비료 기사만 남기고 반도체는 뺀다", async () => {
    const newsdata = fakeNewsData((q) =>
      q.includes("export ban")
        ? [
            item("China extends urea export restrictions into 2027"),
            item("US tightens chip export controls on Chinese firms", "Semiconductor equipment makers react"),
          ]
        : [],
    );
    const titles = (await fetchOverseasTrade(newsdata)).map((a) => a.title);
    expect(titles).toContain("China extends urea export restrictions into 2027");
    expect(titles).not.toContain("US tightens chip export controls on Chinese firms");
  });

  it("반덤핑은 철강 기사를 빼고 화학 기사를 남긴다", async () => {
    const newsdata = fakeNewsData((q) =>
      q.includes("anti-dumping")
        ? [item("India imposes anti-dumping duty on caustic soda imports"), item("US anti-dumping duties on Korean steel pipes upheld", "steel industry")]
        : [],
    );
    const titles = (await fetchOverseasTrade(newsdata)).map((a) => a.title);
    expect(titles).toEqual(["India imposes anti-dumping duty on caustic soda imports"]);
  });

  it("해상 물류는 운임 기사만, 주식 자동 기사는 뺀다", async () => {
    const newsdata = fakeNewsData((q) =>
      q.includes("freight rates")
        ? [
            item("Container freight rates fall for third week"),
            item("Fed holds rates steady as inflation cools"),
            item("ZIM (NYSE:ZIM) Shares Sold by Example Capital as freight rates fall"),
          ]
        : [],
    );
    const found = await fetchOverseasTrade(newsdata);
    expect(found.map((a) => a.title)).toEqual(["Container freight rates fall for third week"]);
    expect(found[0].topic).toBe("해상 물류");
  });

  it("하루 사용량이 끝나면 받은 만큼만 돌려주고 알린다", async () => {
    let calls = 0;
    const newsdata: NewsDataAdapter = {
      mode: "real",
      async search() {
        calls++;
        if (calls === 1) return { items: [item("China halts exports of phosphate fertilizers")] };
        throw new Error("응답 429, You have exceeded your assigned API credits");
      },
    };
    const warnings: string[] = [];
    const found = await fetchOverseasTrade(newsdata, (m) => warnings.push(m));
    expect(found.map((a) => a.title)).toEqual(["China halts exports of phosphate fertilizers"]);
    expect(warnings).toHaveLength(1);
  });
});
