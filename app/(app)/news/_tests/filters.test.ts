// 이 파일은 기사 거르기 규칙 자동 테스트 역할을 한다.
// 실제로 문제가 됐던 기사 제목들을 그대로 넣어, 규칙을 고쳐도 예전 문제가 다시 생기지 않는지 확인한다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import { isNotNews, isRelevantOverseas, matchesDomesticCategory, matchesDomesticProduct } from "../_lib/collect";
import { DOMESTIC_CATEGORIES, PRODUCTS } from "../_lib/keywords";

const product = (ko: string) => PRODUCTS.find((p) => p.ko === ko)!;
const category = (label: string) => DOMESTIC_CATEGORIES.find((c) => c.label === label)!;

describe("뉴스가 아닌 것 빼기 (해외)", () => {
  it.each([
    ["학술지 논문", "Sustainability, Vol. 18, Pages 12172: Sulfur, Not Phosphorus: The Hidden Bottleneck", ""],
    ["주식 종목 표시", 'Olin Corporation (NYSE:OLN) Stock Rated "Reduce" by Sell-Side Brokerages', ""],
    ["주식 종목 기호", "Occidental Petroleum Corporation $OXY Shares Sold by Jump Financial LLC", ""],
    ["주식 매수 보고", "Lighthouse Investment Partners LLC Buys 202,463 Shares of Occidental Petroleum Corporation", ""],
    ["종목 추천", "Promising Fertilizer Stocks To Research - November 29th", ""],
    ["쇼핑 할인", "68 Best Beauty Black Friday Deals, According To A Vogue Editor", ""],
    ["학술지 출처", "Sulfur, Not Phosphorus", "Multidisciplinary Digital Publishing Institute"],
  ])("%s → 뺀다", (_why, title, source) => {
    expect(isNotNews(title, source)).toBe(true);
  });

  it.each([
    "Six New Urea Plants, Rs 54,000 Crore Investment and a Drive for Self-Reliance",
    "India to Boost Urea Production Capacity to Four Crore Tonnes Yearly",
    "Caustic soda prices surge in Asia on tight supply",
    "Govt's Rs 624 Billion Rabi Fertiliser Subsidy to Aid Demand Recovery",
  ])("진짜 뉴스는 남긴다: %s", (title) => {
    expect(isNotNews(title, "Some News")).toBe(false);
  });
});

describe("해외 기사가 품목과 관련 있는지", () => {
  it("생활 기사(바디워시)는 요약에 글리세린이 있어도 뺀다", () => {
    expect(isRelevantOverseas("Best Body Wash for Glowing Skin", "Formulated with glycerin and shea butter", ["glycerin"])).toBe(false);
  });

  it("품목이 제목에 있으면 남긴다", () => {
    expect(isRelevantOverseas("India to Boost Urea Production Capacity", "", ["urea"])).toBe(true);
  });

  it("다른 낱말 속에 섞인 말에 걸리지 않는다 (sustainability 의 stain, chairman 의 hair)", () => {
    expect(isRelevantOverseas("Sustainability push lifts urea demand", "", ["urea"])).toBe(true);
    expect(isRelevantOverseas("Chairman says urea output to rise", "", ["urea"])).toBe(true);
  });

  it("요약에만 있으면 제목에 업계 말이 있어야 남긴다", () => {
    expect(isRelevantOverseas("Fertiliser subsidy to aid demand recovery", "DAP and diammonium phosphate supply", ["diammonium phosphate"])).toBe(true);
    expect(isRelevantOverseas("Nissan built a weather room in the desert", "sprayed with magnesium chloride", ["magnesium chloride"])).toBe(false);
  });
});

describe("국내 품목 뉴스 규칙", () => {
  it("의약품 기사는 품목 이름이 있어도 뺀다 (중조)", () => {
    expect(
      matchesDomesticProduct("아주약품, CSO 복수코드 확대…고혈압약 4종 공급 조정", "탄산수소나트륨 성분 제품 공급", product("중조")),
    ).toBe(false);
  });

  it("요약에만 있어도 제목에 업계 말(가동 중단)이 있으면 남긴다 (가성소다)", () => {
    expect(
      matchesDomesticProduct('LG화학 中 톈진 PVC 설비 가동 중단…"재가동 계획 없어"', "PVC와 가성소다를 생산하는 설비", product("가성소다")),
    ).toBe(true);
  });

  it("요약에만 있고 제목이 회사 수상 소식이면 뺀다", () => {
    expect(
      matchesDomesticProduct("금호미쓰이화학, 지속가능성보고서상 수상", "가성소다 생산 공정의 폐수를 재활용", product("가성소다")),
    ).toBe(false);
  });

  it("인산 연료전지 기사는 뺀다", () => {
    expect(matchesDomesticProduct('[모닝 리포트] "두산퓨얼셀, 백금 가격 하락"', "인산형 연료전지", product("인산"))).toBe(false);
  });
});

describe("국내 무역 이슈 분류", () => {
  it("철강 관세 기사는 수입 규제·관세에서 뺀다", () => {
    expect(matchesDomesticCategory("美 '과잉생산 관세' 초읽기…철강업계, 중국산 수입 촉각", category("수입 규제·관세"))).toBe(false);
  });

  it("중국산 화학 원료 반덤핑은 남긴다", () => {
    expect(matchesDomesticCategory("무역위, 중국산 PVC 수지에 반덤핑 관세 의결…화학업계 촉각", category("수입 규제·관세"))).toBe(true);
  });

  it("화학물질 건강 연구 기사는 화학물질 규제에서 뺀다", () => {
    expect(matchesDomesticCategory("덜 알려진 '영원한 화학물질' 2종, 간암 위험 최대 2.5배", category("화학물질 규제"))).toBe(false);
  });

  it("화관법 개정 기사는 남긴다", () => {
    expect(matchesDomesticCategory("어기구 의원, 화학물질관리법 개정안 대표발의", category("화학물질 규제"))).toBe(true);
  });

  it("공통 제외어(반도체)가 있으면 뺀다", () => {
    expect(matchesDomesticCategory("반도체 소재 수출 통제…원료 수급 비상", category("공급 차질"))).toBe(false);
  });
});
