// 이 파일은 "거래국 무역"·해외 시장 주제 기사가 따로 버튼 없이 다른 버튼에 함께 보이는지,
// 회사와 먼 산업 제외어가 한 목록인지 확인하는 자동 테스트다 (2026-12-10).
// 가짜 기사로만 확인한다. DB 는 읽지 않는다.

import { describe, expect, it } from "vitest";
import type { DomesticGroup, NewsArticle } from "../_lib/collect";
import { matchesDomesticCategory } from "../_lib/collect";
import {
  DOMESTIC_CATEGORIES, DOMESTIC_COMMON_EXCLUDE, MARKET_TOPIC_LABEL, OTHER_INDUSTRY_WORDS, OVERSEAS_MERGED_TOPICS, OVERSEAS_TRADE_TOPICS,
  PARTNER_TRADE_LABEL, SHOWN_OVERSEAS_TOPICS, partnerTradeShownAs,
} from "../_lib/keywords";
import { mergePartnerDomestic, showOverseasTopic } from "../_lib/partner-trade";

function art(id: string, title: string, day: number, extra: Partial<NewsArticle> = {}): NewsArticle {
  return { source: "newsdata", title, url: `https://example.com/${id}`, press: "가짜 언론사", publishedAt: `2026-12-0${day}T00:00:00Z`, importance: "일반", ...extra };
}
const group = (label: string, articles: NewsArticle[]): DomesticGroup => ({ key: label, label, articles });

describe("거래국 무역을 다른 분류에 함께", () => {
  it("옮겨 갈 분류가 해외 주제·국내 분류에 실제로 있다", () => {
    const overseas = OVERSEAS_TRADE_TOPICS.map((t) => t.label);
    const domestic = DOMESTIC_CATEGORIES.map((c) => c.label);
    expect(overseas).toContain(PARTNER_TRADE_LABEL);
    expect(domestic).toContain(PARTNER_TRADE_LABEL);
    for (const t of ["관세 협상", "수출 통제"]) {
      expect(overseas).toContain(partnerTradeShownAs("overseas", t));
      expect(domestic).toContain(partnerTradeShownAs("domestic", t));
    }
  });

  it("관세 기사는 관세 분류로, 수출 통제 기사는 수출 통제(국내는 공급 차질)로", () => {
    expect(partnerTradeShownAs("overseas", "Trump threatens new tariffs on China")).toBe("반덤핑·관세");
    expect(partnerTradeShownAs("overseas", "China expands export controls on rare earths")).toBe("수출 통제");
    expect(partnerTradeShownAs("overseas", "Beijing move 중국, 희토류 수출 통제 확대")).toBe("수출 통제");
    expect(partnerTradeShownAs("domestic", "트럼프, 베트남산 수입품 관세 46%")).toBe("수입 규제·관세");
    expect(partnerTradeShownAs("domestic", "中, 대미 수출통제 확대")).toBe("공급 차질");
  });

  it("해외: 거래국 무역 주제만 바꾸고, 번역 제목도 함께 본다", () => {
    expect(showOverseasTopic(art("a", "Beijing tightens rules", 3, { topic: PARTNER_TRADE_LABEL, titleKo: "중국, 수출 통제 강화" })).topic).toBe("수출 통제");
    expect(showOverseasTopic(art("b", "US tariff talks with Vietnam", 3, { topic: PARTNER_TRADE_LABEL })).topic).toBe("반덤핑·관세");
    expect(showOverseasTopic(art("c", "Port congestion", 3, { topic: "해상 물류" })).topic).toBe("해상 물류");
  });

  it("국내: 거래국 무역 분류는 없어지고 기사는 받을 분류에 최신순으로, 같은 기사는 한 번만", () => {
    const issues = [
      group("수입 규제·관세", [art("old", "중국산 반덤핑 관세", 2, { category: "수입 규제·관세" }), art("dup", "트럼프 관세 화학", 1, { category: "수입 규제·관세" })]),
      group(PARTNER_TRADE_LABEL, [
        art("new", "트럼프, 인도산 관세 인상", 5, { category: PARTNER_TRADE_LABEL }),
        art("dup", "트럼프 관세 화학", 1, { category: PARTNER_TRADE_LABEL }),
        art("ec", "中, 수출 통제 확대", 4, { category: PARTNER_TRADE_LABEL }),
      ]),
      group("공급 차질", []),
    ];
    const merged = mergePartnerDomestic(issues);
    expect(merged.map((g) => g.label)).toEqual(["수입 규제·관세", "공급 차질"]);
    const tariff = merged[0].articles;
    expect(tariff.map((a) => a.url.split("/").pop())).toEqual(["new", "old", "dup"]);
    expect(tariff[0].category).toBe("수입 규제·관세"); // 기사 꼬리표도 받은 분류 이름으로
    expect(merged[1].articles.map((a) => a.url.split("/").pop())).toEqual(["ec"]);
    expect(issues[0].articles).toHaveLength(2); // 원래 목록은 바꾸지 않는다
  });

  it("거래국 무역 분류가 없으면 그대로", () => {
    const issues = [group("물류·통관", [art("x", "해상운임 상승", 2)])];
    expect(mergePartnerDomestic(issues)).toBe(issues);
  });
});

describe("해외 시장 주제 4개를 '원료 시장' 버튼 하나로", () => {
  it("묶는 주제는 모두 실제 해외 주제이고, 버튼은 한 번만 보인다", () => {
    const labels = OVERSEAS_TRADE_TOPICS.map((t) => t.label);
    for (const t of Object.keys(OVERSEAS_MERGED_TOPICS)) expect(labels).toContain(t);
    expect(SHOWN_OVERSEAS_TOPICS.filter((t) => t === MARKET_TOPIC_LABEL)).toHaveLength(1);
    expect(SHOWN_OVERSEAS_TOPICS).not.toContain("비료·원료 시장");
    expect(SHOWN_OVERSEAS_TOPICS).not.toContain(PARTNER_TRADE_LABEL);
    expect(SHOWN_OVERSEAS_TOPICS).toEqual(["수출 통제", "반덤핑·관세", "공급 차질", "해상 물류", MARKET_TOPIC_LABEL]);
  });

  it("시장 주제 기사는 '원료 시장'으로, 품목 기사(주제 없음)는 그대로", () => {
    expect(showOverseasTopic(art("m", "Urea prices rise in India", 3, { topic: "비료·원료 시장" })).topic).toBe(MARKET_TOPIC_LABEL);
    expect(showOverseasTopic(art("s", "Road salt shortage", 3, { topic: "제설제 시장" })).topic).toBe(MARKET_TOPIC_LABEL);
    const product = art("p", "Caustic soda price", 3, { product: "가성소다" });
    expect(showOverseasTopic(product)).toBe(product);
  });
});

describe("회사와 먼 산업은 한 목록 (2026-12-10)", () => {
  it("국내 공통 제외어가 그 목록이다", () => {
    expect(DOMESTIC_COMMON_EXCLUDE).toBe(OTHER_INDUSTRY_WORDS);
    for (const w of ["반도체", "자동차", "철강", "드론", "인공지능"]) expect(OTHER_INDUSTRY_WORDS).toContain(w);
  });

  it("국내 수입 규제·관세: 화학 말 없이 '수입'·'중국산'만 있는 기사는 빼고, PVC 같은 화학 기사는 남긴다", () => {
    const cat = DOMESTIC_CATEGORIES.find((c) => c.label === "수입 규제·관세")!;
    const keep = (t: string) => matchesDomesticCategory(t, cat, DOMESTIC_COMMON_EXCLUDE);
    expect(keep("무역위, 중국산 PVC 수지에 최대 26% 잠정 덤핑방지관세 건의")).toBe(true);
    expect(keep("정부, 내년 수입 원자재 관세 부담 낮춘다")).toBe(true);
    expect(keep("10월 日·中 로봇 수입 45% 급감…반덤핑 관세 효과")).toBe(false);
    expect(keep("EU, 중국산 타이어에 추가 관세")).toBe(false);
    expect(keep("관세 폭탄에 무역수지 적자")).toBe(false);
  });
});

describe("거래국 무역: 화학 수입과 먼 기사 빼기 (2026-12-11 저장된 73건 점검)", () => {
  const cat = DOMESTIC_CATEGORIES.find((c) => c.key === "partner-trade")!;
  const keepKo = (t: string) => matchesDomesticCategory(t, cat, DOMESTIC_COMMON_EXCLUDE);
  it("국내: 트럼프 타워·아우디·AI 칩·갈륨·타이어는 빼고, 한미 관세 소식은 남긴다", () => {
    expect(keepKo("‘트럼프 타워’로 환심 사기?…베트남의 관세 협상 승부수")).toBe(false);
    expect(keepKo("‘독일 자존심’ 아우디, 관세폭탄에 백기투항…미국 공장 짓는다")).toBe(false);
    expect(keepKo("젠슨 황 증언에도 남은 AI 칩 밀수 의혹…美 수출통제 시험대")).toBe(false);
    expect(keepKo("中, 수출 통제 도입 3년여 만에 처음 미국행 갈륨 선적 승인")).toBe(false);
    expect(keepKo("EU, 중국산 타이어에 추가 관세…K타이어 3사도 '불똥'")).toBe(false);
    expect(keepKo("통상본부장 “美 관세 15% 유지 수차례 확인”⋯ 연말·연초 방미")).toBe(true);
  });
  it("해외: 섬유·트럼프 타워·BBC·스카치·학술 논문은 뺀다", async () => {
    const { keepTradeArticle } = await import("../_lib/collect");
    for (const t of [
      "India faces US textile export tariff disadvantage: GTRI",
      "Vietnam Fast-Tracks Trump Tower in Hanoi After U.S. Tariff Threat",
      "Trump should love a big, beautiful BBC tariff",
      "Why a Scotch tariff dispute will dominate the UK finance minister's India visit",
      "Academic Paper Validates Trump Tariff Strategy as Optimal Economic Policy",
    ]) expect(keepTradeArticle(PARTNER_TRADE_LABEL, t), t).toBe(false);
    expect(keepTradeArticle(PARTNER_TRADE_LABEL, "China, US trading partners hit back at Trump's new tariff plans")).toBe(true);
  });
});
