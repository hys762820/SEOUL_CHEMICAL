// 이 파일은 2026-12-07 화면 기사 점검으로 고친 규칙을 확인하는 자동 테스트다.
// 가짜 기사(실제 점검에서 걸린 제목 모양)로만 확인한다. DB 는 읽지 않는다.

import { describe, expect, it } from "vitest";
import { isNotNews, keepStoredProductArticle, keepTradeArticle, matchesDomesticCategory, type NewsArticle } from "../_lib/collect";
import { AI_FILTER_MODE, DOMESTIC_CATEGORIES, ZH_EXCLUDE_WORDS } from "../_lib/keywords";
import { dropSameEvent } from "../_lib/same-event";

function art(id: string, title: string, day: number, titleKo?: string): NewsArticle {
  return {
    source: "newsdata",
    title,
    titleKo,
    url: `https://example.com/${id}`,
    press: "가짜 언론사",
    publishedAt: `2026-12-0${day}T00:00:00Z`,
    importance: "일반",
  };
}

const CHEM = ["화학", "화학물질", "화학제품", "chemical", "요소", "urea"];

describe("같은 사건 하나만 (same-event)", () => {
  it("같은 나라·같은 무역 조치·3일 안이면 제목이 달라도 하나만", () => {
    const list = [
      art("a", "Thailand Mining-Chemical Export Ban Due Monday", 3, "태국, 월요일부터 광산용 화학물질 수출 금지"),
      art("b", "Myanmar junta says media exaggerate", 2, "미얀마 군정 '언론이 과장'… 태국은 화학물질 수출 금지 추진"),
      art("c", "USA Rare Earth Could Gain From Thai Curbs", 2, "USA Rare Earth, 태국의 대미얀마 화학제품 수출 규제로 매출 증대 기대"),
    ];
    expect(dropSameEvent(list, CHEM).map((a) => a.url.split("/").pop())).toEqual(["a"]);
  });

  it("나라가 다르거나, 나라를 모르거나, 3일이 넘으면 합치지 않는다", () => {
    const list = [
      art("th", "x", 5, "태국, 화학물질 수출 금지"),
      art("in", "y", 5, "인도, 요소 수출 금지"),
      art("none", "z", 5, "화학물질 수출 금지 확산"),
      art("old", "w", 1, "태국, 화학물질 수출 금지 검토"),
    ];
    expect(dropSameEvent(list, CHEM).map((a) => a.url.split("/").pop())).toEqual(["th", "in", "none", "old"]);
  });

  it("같은 운하 소식은 하나만", () => {
    const list = [
      art("s1", "Suez Canal revenue doubles", 3, "수에즈 운하 11월 수입 두 배"),
      art("s2", "Hapag-Lloyd to make full return to Suez Canal", 1, "하파그로이드 '수에즈 운하 완전 복귀'"),
      art("p", "Panama Canal draft limits eased", 2, "파나마 운하 흘수 제한 완화"),
    ];
    expect(dropSameEvent(list, CHEM).map((a) => a.url.split("/").pop())).toEqual(["s1", "p"]);
  });
});

describe("해외 품목 기사 다시 보기 (제목만)", () => {
  it("러닝화 리뷰는 품목 이름이 있어도 뺀다", () => {
    expect(keepStoredProductArticle("I ran 40 miles in the Brooks Glycerin Max 3", ["glycerin"])).toBe(false);
  });
  it("제목에 품목 이름이 없으면 시장 말이 있어야 남긴다", () => {
    expect(keepStoredProductArticle("Thai academic seeks end to mining chemical exports after arsenic in rivers", ["ammonium sulfate"])).toBe(false);
    expect(keepStoredProductArticle("Magadi town feels the heat four months after Tata Chemicals closure", ["soda ash"])).toBe(true);
    expect(keepStoredProductArticle("Urea sales likely to rise 57pc MoM", ["urea"])).toBe(true);
  });
});

describe("비료·원료 시장: 농민·지역 소식 빼기", () => {
  it.each([
    "Pakistani sugarcane farmers face higher fertilizer costs",
    "North Dakota wheat producers face rising fertilizer, fuel costs",
    "'No subsidy misuse in Tiruchy fertiliser units'",
    "Fertiliser subsidy moves to Farmers' Service Centres as Prez Mahama ends handouts",
    "FFS App to curb fertiliser shortages and illegal sales",
    "Fertilizer plant expected to bring hundreds of jobs to Jefferson Parish",
    "Bethlehem Agrees to Pay $26,900 Fine as Sewage Plant Races to Fix Ammonia Problem",
  ])("뺌: %s", (title) => {
    expect(keepTradeArticle("비료·원료 시장", title)).toBe(false);
  });
  it.each([
    "DAP sales surge 17% in November, but farmers lift 5% less urea",
    "Price Risk For Fertilizer Shifting To Farmers?",
    "India approves new wave of urea capacity",
  ])("남김: %s", (title) => {
    expect(keepTradeArticle("비료·원료 시장", title)).toBe(true);
  });
});

describe("국내 분류 제외어", () => {
  const cat = (label: string) => DOMESTIC_CATEGORIES.find((c) => c.label === label)!;
  it.each([
    ["공급 차질", "美의회, 중국車 수입금지 추진"],
    ["수입 규제·관세", "법인세 더 걷지만 관세·부가세 줄어…내년 국세수입 감소"],
    ["물류·통관", "사명바꾼 SK해운 새도약"],
    ["물류·통관", "세계 최초 수소연료전지 크루즈선 운항…해운 시대"],
  ])("%s 에서 뺌: %s", (label, title) => {
    expect(matchesDomesticCategory(title, cat(label), [])).toBe(false);
  });
  it("해운 운임 기사는 남김", () => {
    expect(matchesDomesticCategory("글로벌 해운 운임 2주 연속 상승", cat("물류·통관"), [])).toBe(true);
  });
});

describe("그 밖의 제외", () => {
  it("AI 가 관련 적음으로 본 기사는 화면에서 뺀다", () => {
    expect(AI_FILTER_MODE).toBe("hide");
  });
  it("중국 원문: 의약품 캡슐 기사", () => {
    expect(ZH_EXCLUDE_WORDS.some((w) => "中國同輻(01763)：中核海得威尿素[¹⁴C]膠囊通過一致性評價".includes(w))).toBe(true);
  });
  it("백가호 글은 뉴스가 아니다", () => {
    expect(isNotNews("荣成 融雪剂", "百度新闻")).toBe(true);
  });
});

describe("거래국 무역 (2026-12-07, 중국·인도·베트남·미국)", () => {
  const cat = DOMESTIC_CATEGORIES.find((c) => c.key === "partner-trade")!;
  it.each([
    "中 과잉생산 막으려다 동맹국 때려…美서도 301조 관세 비판 잇따라",
    "트럼프 또 압박…“미국에 공장 안 지으면 300% 관세”",
  ])("국내 남김: %s", (title) => {
    expect(matchesDomesticCategory(title, cat, [])).toBe(true);
  });
  it.each([
    "트럼프 관세 압박 속 TSMC “투자 확대” SK는 “철회”",
    "K반도체 앞 커지는 미국 수출통제 변수",
    "멕시코도 美 자동차 관세 인하 추진",
    "한-메르코수르 무역협정 5년 만에 협상 재개", // 거래 국가가 아님
  ])("국내 뺌: %s", (title) => {
    expect(matchesDomesticCategory(title, cat, [])).toBe(false);
  });
  it.each([
    ["China, US trading partners hit back at Trump's new tariff plans", true],
    ["Trump Again Claims Tariff Threat Ended India-Pakistan Conflict", false],
    ["Trump Says TSMC Will Likely Build Texas Plant, Revives 300% Tariff Threat", false],
    ["Bulk whisky stuck at Indian ports as UK and India try to settle tariff row", false],
  ])("해외: %s → %s", (title, keep) => {
    expect(keepTradeArticle("거래국 무역", title as string)).toBe(keep);
  });
});
