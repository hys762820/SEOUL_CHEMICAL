// 이 파일은 해외 무역 이슈 수집 자동 테스트 역할을 한다.
// 실제 NewsData 대신 가짜 응답을 넣어, 주제별 거르기(화학·비료 관련만, 뉴스가 아닌 것 빼기)를 확인한다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import type { NewsDataAdapter, NewsDataItem } from "../_adapters/newsdata";
import { fetchChineseNews, fetchDomesticFromNewsData, fetchOverseas, fetchOverseasTrade, groupOverseasQueries, zhBodyProductOf, zhProductOf, zhTradeProductOf } from "../_lib/collect";
import { DEFAULT_RULES } from "../_lib/rules";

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
      q.includes("export OR exports")
        ? [
            item("China extends urea export restrictions into 2027"),
            item("US tightens chip export controls on Chinese firms", "Semiconductor equipment makers react"),
            // 2026-12-01 실제로 받은 기사: "ban ... exports" 처럼 낱말이 떨어져 있어도 남긴다
            item("Ministry of Agriculture proposes six-month ban on mineral fertilizer exports outside EAEU"),
          ]
        : [],
    );
    const titles = (await fetchOverseasTrade(newsdata)).map((a) => a.title);
    expect(titles).toContain("China extends urea export restrictions into 2027");
    expect(titles).not.toContain("US tightens chip export controls on Chinese firms");
    expect(titles).toContain("Ministry of Agriculture proposes six-month ban on mineral fertilizer exports outside EAEU");
  });

  it("비료·원료 시장은 업계 소식만 남기고 사건·주식 기사는 뺀다 (2026-12-01 실제 제목)", async () => {
    const newsdata = fakeNewsData((q) =>
      q.startsWith("fertilizer OR")
        ? [
            item("CF Industries to acquire Mosaic's Faustina ammonia facility in Louisiana for $600 million"),
            item("Nutrien Targets 9% Boost in Potash Fertilizer Output by 2029"),
            item("Major Indian fertilizer producer eyes higher imports from Russia"),
            item("Two arrested in Waterville after troopers find drugs hidden in plant fertilizer, police say"),
            item("Fertilizer Stocks To Research - November 30th"),
          ]
        : [],
    );
    const titles = (await fetchOverseasTrade(newsdata)).map((a) => a.title);
    expect(titles).toContain("CF Industries to acquire Mosaic's Faustina ammonia facility in Louisiana for $600 million");
    expect(titles).toContain("Nutrien Targets 9% Boost in Potash Fertilizer Output by 2029");
    expect(titles).toContain("Major Indian fertilizer producer eyes higher imports from Russia");
    expect(titles).not.toContain("Two arrested in Waterville after troopers find drugs hidden in plant fertilizer, police say");
    expect(titles).not.toContain("Fertilizer Stocks To Research - November 30th");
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

describe("중국 원문 뉴스", () => {
  const active = DEFAULT_RULES.activeProducts.map((p) => p.ko);

  it.each([
    ["华鲁恒升尿素报价月内小幅上行", "요소"],
    ["磷酸二铵出口窗口打开", "DAP"], // 磷酸(인산)보다 磷酸二铵(DAP)을 먼저 본다
    ["烧碱期货年内跌超三成", "가성소다"],
    ["史丹利谈复合肥行业市场需求", ""], // 비료 일반: 품목 없이 남김
    ["14.45亿元大手笔！湖北宜化拟投建磷石膏制酸项目，投产后可年产80万吨硫酸", ""], // 업계 소식: 硫酸 + 项目
  ])("%s → %s", (title, product) => {
    expect(zhProductOf(title, active)).toBe(product);
  });

  it.each([
    "不吃早餐傷膽囊易肥胖", // 肥胖(비만): 化肥로 찾아도 섞여 들어오는 기사
    "磷酸铁锂正极排产连降", // 리튬인산철 배터리
    "詐團標記為肥羊",
    "硫酸的用途有哪些", // 업계 말만 있고 가격·생산·설비 말이 없으면 버림
    "农业ETF鹏华(159041)、化工ETF鹏华(159870)标的指数均红盘向上，欧洲大幅削减化肥与合成氨产能", // 펀드 홍보 기사
  ])("관련 없는 기사는 버린다: %s", (title) => {
    expect(zhProductOf(title, active)).toBeNull();
  });

  it("중국어 제목 검색으로 받아 '중국 원문' 주제와 품목을 붙인다", async () => {
    const asked: { language?: string; inTitle?: boolean }[] = [];
    const newsdata: NewsDataAdapter = {
      mode: "real",
      async search(_q, _page, options) {
        asked.push(options ?? {});
        return { items: [item("华鲁恒升尿素报价月内小幅上行"), item("不吃早餐傷膽囊易肥胖")] };
      },
    };
    const found = await fetchChineseNews(newsdata);
    // 쇼핑 사이트 글은 품목 이름이 있어도 뺀다
    const shop: NewsDataAdapter = { mode: "real", search: async () => ({ items: [{ ...item("冬天多久洗一次车？看路有没有撒融雪剂"), sourceName: "Smzdm" }] }) };
    expect(await fetchChineseNews(shop)).toEqual([]);
    expect(asked.every((o) => o.language === "zh")).toBe(true);
    expect(asked.some((o) => o.inTitle === false)).toBe(true); // 본문 검색 묶음도 있다
    expect(found.map((a) => [a.title, a.topic, a.product])).toEqual([["华鲁恒升尿素报价月内小幅上行", "중국 원문", "요소"]]);
  });
});

describe("해외 품목 검색 묶기 (하루 무료 사용량 아끼기)", () => {
  it("품목 검색어를 100자 안에서 묶어 검색 횟수를 줄인다", () => {
    const groups = groupOverseasQueries(DEFAULT_RULES.activeProducts);
    expect(groups.every((g) => g.query.length <= 100)).toBe(true);
    expect(groups.flatMap((g) => g.products).length).toBe(DEFAULT_RULES.activeProducts.length); // 빠진 품목 없음
    expect(groups.length).toBeLessThan(DEFAULT_RULES.activeProducts.length / 2);
  });

  it("묶어서 찾아도 기사는 제목에 나온 품목으로 나뉜다", async () => {
    const newsdata: NewsDataAdapter = {
      mode: "real",
      async search(q) {
        return q.includes("caustic soda")
          ? { items: [item("Caustic soda prices firm in Asia"), item("Soda ash glut weighs on exporters")] }
          : { items: [] };
      },
    };
    const found = await fetchOverseas(newsdata);
    expect(found.map((a) => [a.title, a.product]).sort()).toEqual(
      [["Caustic soda prices firm in Asia", "가성소다"], ["Soda ash glut weighs on exporters", "소다회"]].sort(),
    );
  });
});

describe("넓은 주제: 알칼리·염소 시장, 제설제 시장", () => {
  it("업계 소식은 남기고 생활 기사는 뺀다", async () => {
    const newsdata: NewsDataAdapter = {
      mode: "real",
      async search(q) {
        if (q.includes("chlor-alkali"))
          return { items: [item("Asia caustic soda prices firm on plant outages"), item("How to keep your pool chlorine balanced this winter")] };
        if (q.includes("road salt"))
          return { items: [item("Cities face road salt shortage as early snow hits Midwest"), item("DIY rock salt lamp ideas for winter")] };
        return { items: [] };
      },
    };
    const titles = (await fetchOverseasTrade(newsdata)).map((a) => a.title);
    expect(titles).toContain("Asia caustic soda prices firm on plant outages");
    expect(titles).toContain("Cities face road salt shortage as early snow hits Midwest");
    expect(titles).not.toContain("How to keep your pool chlorine balanced this winter");
    expect(titles).not.toContain("DIY rock salt lamp ideas for winter");
  });

  it("해상 물류에서 항공 화물 기사는 뺀다", async () => {
    const newsdata: NewsDataAdapter = {
      mode: "real",
      search: async (q) => (q.includes("freight rates") ? { items: [item("Air freight rates climb 8.7% in Q4 on tight capacity"), item("Container rates rise as carriers return to Suez")] } : { items: [] }),
    };
    const titles = (await fetchOverseasTrade(newsdata)).map((a) => a.title);
    expect(titles).not.toContain("Air freight rates climb 8.7% in Q4 on tight capacity");
    expect(titles).toContain("Container rates rise as carriers return to Suez");
  });
});

describe("중국 원문 뉴스: 본문 검색·무역 키워드", () => {
  const active = DEFAULT_RULES.activeProducts.map((p) => p.ko);

  it("제목이 시황 기사이고 요약에 품목이 나오면 남긴다", () => {
    // 여러 품목이 나오면 품목 목록(ZH_PRODUCT_TERMS) 순서로 먼저 맞는 품목 하나로 본다
    expect(zhBodyProductOf("商品日报（11月30日）：沪锡沪银双双涨超5%", "纯碱期货小幅下跌，尿素现货报价持稳", active)).toBe("요소");
    expect(zhBodyProductOf("商品日报（11月30日）", "纯碱期货小幅下跌", active)).toBe("소다회");
  });

  it("제목이 시황 기사가 아니거나 주식 시세 기사면 뺀다", () => {
    expect(zhBodyProductOf("油皮洗面奶怎么选", "含有尿素成分的护肤品", active)).toBeNull();
    expect(zhBodyProductOf("化肥概念股涨停 板块走强", "尿素价格上涨", active)).toBeNull();
  });

  it("무역 키워드 기사는 화학·비료 관련만 남긴다", () => {
    expect(zhTradeProductOf("商务部：对部分化肥实施出口法检", active)).toBe("");
    expect(zhTradeProductOf("尿素出口配额正式下发", active)).toBe("요소");
    expect(zhTradeProductOf("美国扩大芯片出口管制", active)).toBeNull();
  });
});

describe("해외 무역 이슈: 공급 차질", () => {
  it("화학·비료 공장 가동 중단·불가항력은 남기고, 정부 셧다운·정전은 뺀다", async () => {
    const newsdata: NewsDataAdapter = {
      mode: "real",
      async search(q) {
        return q.includes("force majeure")
          ? {
              items: [
                item("Yara declares force majeure on ammonia supply after plant outage"),
                item("Caustic soda plant shutdown tightens Asian supply"),
                item("Government shutdown delays trade data", "Chemical import statistics postponed"),
                item("Power outage hits city after storm", "Chlorine supply for water plant unaffected"),
              ],
            }
          : { items: [] };
      },
    };
    const titles = (await fetchOverseasTrade(newsdata)).map((a) => a.title);
    expect(titles).toContain("Yara declares force majeure on ammonia supply after plant outage");
    expect(titles).toContain("Caustic soda plant shutdown tightens Asian supply");
    expect(titles).not.toContain("Government shutdown delays trade data");
    expect(titles).not.toContain("Power outage hits city after storm");
  });
});

describe("국내 뉴스 (NewsData 한국어 기사, 네이버 대신)", () => {
  it("무역 이슈는 네이버 때와 같은 분류 규칙으로, 품목은 제목 단어로 나눈다", async () => {
    const asked: { q: string; language?: string; inTitle?: boolean }[] = [];
    const newsdata: NewsDataAdapter = {
      mode: "real",
      async search(q, _page, options) {
        asked.push({ q, ...options });
        return {
          items: [
            { ...item("무역위, 중국산 PVC 수지에 최대 26% 잠정 덤핑방지관세 건의"), sourceName: "뉴시스" },
            { ...item("美, 한국산 유압실린더에 159% 반덤핑 관세 추진"), sourceName: "매일경제" }, // 화학이 아니라 빠짐
            { ...item("인천시, 강설 3시간 전 제설제 살포"), sourceName: "동아일보" },
            { ...item("[기자수첩] 석유화학 감산 뒤 남는 것은"), sourceName: "뉴스웨이" }, // 칼럼은 빠짐
          ],
        };
      },
    };
    const { issues, products } = await fetchDomesticFromNewsData(newsdata);
    expect(asked.every((a) => a.language === "ko")).toBe(true);
    // 무역 이슈는 제목 검색만, 품목은 제목 검색 + 본문 검색 (한국어 기사는 제목에 품목 이름이 드물다)
    expect(asked.filter((a) => a.q.includes("반덤핑")).every((a) => a.inTitle)).toBe(true);
    expect(asked.some((a) => a.q.includes("염화칼슘") && a.inTitle === false)).toBe(true);
    expect(asked.every((a) => a.q.length <= 100)).toBe(true);
    const regulation = issues.find((g) => g.label === "수입 규제·관세")!;
    expect(regulation.articles.map((a) => a.title)).toEqual(["무역위, 중국산 PVC 수지에 최대 26% 잠정 덤핑방지관세 건의"]);
    expect(regulation.articles[0]).toMatchObject({ source: "newsdata", topic: "국내 기사", category: "수입 규제·관세" });
    const snow = products.find((g) => g.label === "제설용 소금")!;
    expect(snow.articles.map((a) => a.title)).toContain("인천시, 강설 3시간 전 제설제 살포");
    expect([...issues, ...products].flatMap((g) => g.articles).some((a) => a.title.includes("기자수첩"))).toBe(false);
  });
});
