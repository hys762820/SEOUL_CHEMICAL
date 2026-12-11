// 이 파일은 2026-12-07 화면 기사 점검으로 고친 규칙을 확인하는 자동 테스트다.
// 가짜 기사(실제 점검에서 걸린 제목 모양)로만 확인한다. DB 는 읽지 않는다.

import { describe, expect, it } from "vitest";
import { isNotNews, keepStoredProductArticle, keepTradeArticle, matchesDomesticCategory, type NewsArticle } from "../_lib/collect";
import { AI_FILTER_MODE, DOMESTIC_CATEGORIES, DOMESTIC_COMMON_EXCLUDE, ZH_EXCLUDE_WORDS } from "../_lib/keywords";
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
    // 반도체·자동차 같은 회사와 먼 산업은 공통 제외어(OTHER_INDUSTRY_WORDS, 2026-12-10 한 목록)로 빠진다
    expect(matchesDomesticCategory(title, cat, DOMESTIC_COMMON_EXCLUDE)).toBe(false);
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

describe("2026-12-07 서울케미칼 미팅 반영", () => {
  it("모든 기본 품목(꺼 둔 고체연료 빼고)에 HS 코드가 있다", async () => {
    const { PRODUCTS, PRODUCT_HS } = await import("../_lib/keywords");
    const missing = PRODUCTS.filter((p) => p.ko !== "고체연료" && !PRODUCT_HS[p.ko]?.length).map((p) => p.ko);
    expect(missing).toEqual([]);
  });

  it("검색칸에 HS 코드를 넣으면 그 품목으로 거른다", async () => {
    const { productsByHs } = await import("../_lib/product-filter");
    const filters = [
      { name: "가성소다", words: ["가성소다", "caustic soda"], hs: ["2815.11", "2815.12"] },
      { name: "요소", words: ["요소수", "urea"], hs: ["3102.10"] },
    ];
    expect(productsByHs("2815", filters).map((p) => p.name)).toEqual(["가성소다"]);
    expect(productsByHs("3102.10", filters).map((p) => p.name)).toEqual(["요소"]);
    expect(productsByHs("관세", filters)).toEqual([]);
    expect(productsByHs("12", filters)).toEqual([]); // 4자리보다 짧으면 HS 코드로 보지 않는다
  });

  it("품목 거르기는 한국어 이름과 영어 이름(번역 제목 포함)을 모두 본다", async () => {
    const { hasProductWord } = await import("../_lib/product-filter");
    const words = ["가성소다", "caustic soda"];
    expect(hasProductWord(art("a", "China caustic soda export curbs", 5), words)).toBe(true);
    expect(hasProductWord(art("b", "x", 5, "중국, 가성소다 수출 제한"), words)).toBe(true);
    expect(hasProductWord(art("c", "Urea prices fall", 5), words)).toBe(false);
  });

  it("해외 '기초 화학 원료'·국내 '화학 원료 시장' 규칙", () => {
    const cat = DOMESTIC_CATEGORIES.find((c) => c.key === "chemical-market")!;
    expect(matchesDomesticCategory("[단독] '여수 1호' 석유화학 사업재편 실타래 풀렸다", cat, [])).toBe(true);
    expect(matchesDomesticCategory("석유화학주 강세…목표가 상향", cat, [])).toBe(false);
    expect(keepTradeArticle("기초 화학 원료", "Special Story: Fomepizole Injection Can Help Save Victims Of Methanol Poisoning")).toBe(false);
  });
});

describe("2026-12-07 2차 직원 입장 점검: 새로 들어온 엉뚱한 기사", () => {
  it.each([
    ["알칼리·염소 시장", "Nay Pyi Taw increases chlorine levels in water supply to prevent diarrhoeal diseases"],
    ["비료·원료 시장", "Punjab Reports 5,142 Fertilizer Inspections in Two-Week Crackdown on Black Marketing"],
    ["비료·원료 시장", "Organic fertiliser from waste meets farmers' demand"],
  ])("%s 에서 뺌: %s", (topic, title) => {
    expect(keepTradeArticle(topic, title)).toBe(false);
  });
  it("비료 가격 기사는 남김", () => {
    expect(keepTradeArticle("비료·원료 시장", "MFSPEA sets Dec fertilizer reference prices for Yangon")).toBe(true);
  });
});


describe("직원 입장 점검 4차 (2026-12-07)", () => {
  it("같은 기사(주소)는 탭이 달라도 같은 한국어 제목", async () => {
    const { sameTitleKoPerUrl } = await import("../_lib/text");
    const out = sameTitleKoPerUrl([
      { url: "u1", titleKo: "요소 판매량, 57% 증가 전망", topic: "비료·원료 시장" },
      { url: "u1", titleKo: "요소 판매, 57% 증가 전망", topic: undefined },
      { url: "u2", titleKo: "다른 기사" },
      { url: "u3" },
    ]);
    expect(out.map((a) => a.titleKo)).toEqual(["요소 판매량, 57% 증가 전망", "요소 판매량, 57% 증가 전망", "다른 기사", undefined]);
  });
  it("제설제 시장: 비행기·공항 제빙액 기사는 뺀다", async () => {
    const { keepTradeArticle } = await import("../_lib/collect");
    expect(keepTradeArticle("제설제 시장", "Signature Aviation Secures Long-Term Deicing Fluid Supply Amid Market Constraints")).toBe(false);
    expect(keepTradeArticle("제설제 시장", "Kentucky lawmakers weigh road salt costs ahead of winter weather")).toBe(true);
  });
});

describe("직원 입장 점검 5차 (2026-12-08 새 수집 기사)", () => {
  it("주소에 의견·칼럼 칸이 있으면 기사가 아니다", async () => {
    const { isNotNews } = await import("../_lib/collect");
    expect(isNotNews("The country's soil pays the price for cheap urea", "The Indian Express", "https://indianexpress.com/article/opinion/columns/india-soil-health-x/")).toBe(true);
    expect(isNotNews("Urea sales likely to rise 57pc MoM", "Business Recorder", "https://www.brecorder.com/news/40393/urea-sales")).toBe(false);
  });
  it("중국 원문: 리튬·나트륨 배터리 소재 기사는 뺀다", async () => {
    const { ZH_EXCLUDE_WORDS } = await import("../_lib/keywords");
    for (const t of ["【SMM锂矿快讯】津巴布韦修改锂精矿出口税", "年产3万吨！磷酸焦磷酸铁钠项目落户云南"]) {
      expect(ZH_EXCLUDE_WORDS.some((w) => t.includes(w))).toBe(true);
    }
    expect(ZH_EXCLUDE_WORDS.some((w) => "印尼10月硫磺硫酸进出口".includes(w))).toBe(false);
  });
  it("거래국 무역: 관세 협상 중 골프 행사 기사는 뺀다", async () => {
    const { keepTradeArticle } = await import("../_lib/collect");
    expect(keepTradeArticle("거래국 무역", "Eric Trump is set to meet Vietnam's leader at golf gala amid tariff talks and real estate deals")).toBe(false);
  });
});

describe("열어도 읽을 수 없는 글 (2026-12-11)", () => {
  it("비밀번호 글과 investing.com 녹취는 뉴스가 아니다", async () => {
    const { isUnreadable } = await import("../_lib/collect");
    expect(isUnreadable("Protected: Blue ammonia market outlook")).toBe(true);
    expect(isUnreadable("Atlas Salt at growth conference", "https://kr.investing.com/news/transcripts/atlas-salt-1234")).toBe(true);
    expect(isUnreadable("Urea prices rise", "https://www.investing.com/news/commodities-news/urea-1")).toBe(false);
  });
});

describe("2026-12-11 전체 점검: 회사와 먼 기사", () => {
  it("비철금속·소송·보건 사업·플랜테이션·시공사·철도·자동차 운반선·중국 지방 제설 기사는 빠진다", async () => {
    const { DOMESTIC_COMMON_EXCLUDE, OVERSEAS_EXCLUDE_WORDS } = await import("../_lib/keywords");
    const { isZhLocalSnowNews, isDomesticNotNews } = await import("../_lib/collect");
    const { titleHas } = await import("../_lib/importance");
    const ex = (t: string) => OVERSEAS_EXCLUDE_WORDS.some((w) => titleHas(t.toLowerCase(), w));
    expect(DOMESTIC_COMMON_EXCLUDE.some((w) => "고려아연, 원자재 수급 불안 대비…조달청과 비축 협약".includes(w))).toBe(true);
    expect(ex("Missouri sues fertilizer industry, claiming it drives up farming and food costs")).toBe(true);
    expect(ex("Rohit Thakur Seeks Rs. 50 Crore for Healthcare Projects in Jubbal and Kotkhai")).toBe(true);
    expect(ex("Plantation costs set to rise in 2027 on fertiliser, wage pressures")).toBe(true);
    expect(ex("Petrochemical EPC contractors: Samsung E&A, Tecnimont, Hyundai E&C")).toBe(true);
    expect(isZhLocalSnowNews("平顺县备下80吨融雪剂、47个小区配供热网格员")).toBe(true);
    expect(isDomesticNotNews("GS칼텍스 석유화학 적자 지속 : 허세홍 경영 리더십 시험대", "Huffington Post Korea")).toBe(true);
    // 남아야 하는 기사
    expect(isZhLocalSnowNews("融雪剂价格上涨，氯化钙出口增加")).toBe(false);
    expect(ex("Fertilizer trade hit from Hormuz disruption will lift food prices next year")).toBe(false);
    expect(ex("Kentucky lawmakers weigh road salt costs ahead of winter weather")).toBe(false);
    expect(DOMESTIC_COMMON_EXCLUDE.some((w) => "구리시, 강설 대비 제설제 비축".includes(w))).toBe(false);
  });
});
