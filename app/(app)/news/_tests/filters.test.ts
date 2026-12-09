// 이 파일은 기사 거르기 규칙 자동 테스트 역할을 한다.
// 실제로 문제가 됐던 기사 제목들을 그대로 넣어, 규칙을 고쳐도 예전 문제가 다시 생기지 않는지 확인한다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import { isDomesticNotNews, isNotNews, keepTradeArticle, isRelevantOverseas, matchesDomesticCategory, matchesDomesticProduct } from "../_lib/collect";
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

describe("국내 기사 중 뉴스로 보기 어려운 것 빼기 (2026-12-01 화면 점검)", () => {
  it.each([
    ["칼럼", "[조홍균의 금융경제 읽기] 관세의 역설…미국은 표심이, 세계는 교역로...", "kpinews.kr"],
    ["기자수첩", "석유화학 감산 뒤 남는 것은 무엇인가[기자수첩]", "newsway.co.kr"],
    ["주식 기사", "[클릭 e종목]\"누보, 코팅비료 증설·미국 말차 수출 '쌍끌이'…내년 영업...", "view.asiae.co.kr"],
    ["IR 보고서", "한국IR협의회 “누보, 코팅비료 캐파 2배 확대·말차 수출 성장…내년 ...", "etoday.co.kr"],
    ["생활 상식 언론사", "스노글로브 속 반짝이 늦게 가라앉는 건 글리세린 때문", "vegannews.co.kr"],
  ])("%s 는 뺀다", (_, title, press) => {
    expect(isDomesticNotNews(title, press)).toBe(true);
  });

  it("일반 기사는 남긴다", () => {
    expect(isDomesticNotNews("무역위, 중국산 PVC 수지에 최대 26% 잠정 덤핑방지관세 건의", "mediapen.com")).toBe(false);
  });

  it('요약에만 품목 이름이 있으면 "공급망"은 업계 말로 치지 않는다', () => {
    expect(matchesDomesticProduct("경기도의회 김성태 의원, 국산 조사료 공급망 확대 촉구", "요소 비료 가격 부담", product("요소"))).toBe(false);
    expect(matchesDomesticProduct("브라질 비료 수입이 막히면 우리 집 식탁에 생기는 일", "요소 비료 수입", product("요소"))).toBe(true);
  });
});

describe("해외 보도자료 빼기", () => {
  it("Ein Presswire 보도자료는 뉴스가 아니다", () => {
    expect(isNotNews("China Top 4 Leading Sodium Gluconate For Water Treatment Exporters", "Ein Presswire")).toBe(true);
    expect(isNotNews("Sodium Hydroxide Market: Industrial Demand, Emerging Applications", "Express-press-release")).toBe(true);
    expect(isNotNews("AMUFERT Signs $1.45 Billion Financing for Angola Fertilizer Plant", "Econotimes")).toBe(false);
  });
});

describe("해외 무역 이슈: 해상 물류는 세계 운임·주요 항로나 화학 관련만", () => {
  it.each([
    ["한 지역 항만 소식", "Mombasa freight firms push for centralised port fees and faster clearance", false],
    ["광고 글", "Sustainable Logistics Guide: How To Source From A Wholesale Modular Container House Supplier In China", false],
    ["세계 운임", "Container rates climb for third week as Drewry index rises", true],
    ["주요 항로", "Carriers return to Suez as Red Sea attacks ease", true],
    ["화학 화물", "Urea shipments delayed as freight costs rise", true],
  ])("%s", (_, title, keep) => {
    expect(keepTradeArticle("해상 물류", title as string)).toBe(keep);
  });

  it("다른 주제는 이 규칙을 쓰지 않는다", () => {
    expect(keepTradeArticle("반덤핑·관세", "India extends anti-dumping duty on steel")).toBe(true);
    expect(keepTradeArticle(undefined, "AMUFERT Signs Financing")).toBe(true);
  });
});

describe("해외 의견 글 빼기", () => {
  it('"Opinion:" 같은 의견 글은 뉴스가 아닌 것으로 본다', async () => {
    const { isNotNews } = await import("../_lib/collect");
    expect(isNotNews("Opinion: Permitting reform can help fertilizer producers deliver for American farmers", "Agri Pulse")).toBe(true);
    expect(isNotNews("Editorial — Fertilizer prices and farmers", "Some Paper")).toBe(true);
    expect(isNotNews("Price Risk For Fertilizer Shifting To Farmers?", "No-till Farmer")).toBe(false);
    expect(isNotNews("Nutrien plans fertilizer sales boost of 2 million metric tons", "Transport Topics")).toBe(false);
  });
});

describe("언론사 이름 다듬기", () => {
  it("주소 모양 언론사 이름에서 https://·www.·끝의 / 를 뗀다", async () => {
    const { cleanPress } = await import("../_lib/text");
    expect(cleanPress("Https://www.wmbfnews.com")).toBe("wmbfnews.com");
    expect(cleanPress("http://example.com/")).toBe("example.com");
    expect(cleanPress("Bloomberg")).toBe("Bloomberg");
  });
});

describe("오류 문구", () => {
  it("Claude 충전 금액 부족을 알기 쉬운 말로 바꾼다", async () => {
    const { friendlyError } = await import("../_lib/messages");
    expect(friendlyError('제목 번역 전부 실패: 400 {"message":"Your credit balance is too low to access the Anthropic API."}')).toContain("충전");
  });
  it("KOTRA(공공데이터포털) 일시 오류는 어느 나라인지와 다음 수집 때 다시 받는다는 말로 짧게 보인다 (2026-12-04 실제 문구)", async () => {
    const { friendlyError } = await import("../_lib/messages");
    expect(friendlyError("KOTRA 해외시장뉴스 중국 받지 못함: KOTRA 해외시장뉴스 (중국 1쪽) 실패: HTTP 에러")).toBe(
      "KOTRA 서버(공공데이터포털)가 잠시 응답하지 않아 중국 기사를 이번에 받지 못했습니다. 다음 수집 때 다시 받습니다",
    );
  });
  it("\"어플리케이션 에러\"로 온 일시 오류도 품목 이름만 남겨 짧게 보인다 (2026-12-08 실제 문구)", async () => {
    const { friendlyError } = await import("../_lib/messages");
    const raw =
      'KOTRA 해외시장뉴스 품목 검색 "염화칼슘" 받지 못함: KOTRA 해외시장뉴스 (제목 "염화칼슘") 실패: 어플리케이션 에러 / ' +
      'KOTRA 해외시장뉴스 품목 검색 "요소" 받지 못함: KOTRA 해외시장뉴스 (제목 "요소") 실패: 어플리케이션 에러 외 1건';
    expect(friendlyError(raw)).toBe(
      "KOTRA 서버(공공데이터포털)가 잠시 응답하지 않아 염화칼슘·요소 기사를 이번에 받지 못했습니다. 다음 수집 때 다시 받습니다",
    );
  });
});

describe("언론사 이름 다듬기 (2026-12-04 실제 이름)", () => {
  it("끝의 \"-\"와 이름 뒤 구호를 뗀다", async () => {
    const { cleanPress } = await import("../_lib/text");
    expect(cleanPress("Abbo News - ")).toBe("Abbo News");
    expect(cleanPress("한국경제 - 성공을 부르는 습관")).toBe("한국경제");
    expect(cleanPress("https://www.cleveland19.com/")).toBe("cleveland19.com");
  });
});

describe("번역 제목 표기 맞추기 (2026-12-04)", () => {
  it("띄어쓰기와 회사 이름을 정해 둔 표기로 바꾼다", async () => {
    const { normalizeKoTitle } = await import("../_lib/text");
    expect(normalizeKoTitle("수에즈운하 11월 수입 두 배")).toBe("수에즈 운하 11월 수입 두 배");
    expect(normalizeKoTitle("Nutrien, 2029년까지 칼리 생산 9% 확대")).toBe("뉴트리엔, 2029년까지 칼리 생산 9% 확대");
    expect(normalizeKoTitle("타타케미컬스, 우수상 3관왕")).toBe("타타케미칼, 우수상 3관왕");
    expect(normalizeKoTitle("Mosaics 전시회")).toBe("Mosaics 전시회");
  });
});

describe("해외 논문·수상 홍보 글 빼기", () => {
  it("임상시험 논문과 수상 홍보 글은 뉴스가 아닌 것으로 본다", async () => {
    const { isNotNews } = await import("../_lib/collect");
    expect(isNotNews("Cilastatin versus sodium thiosulfate for prevention of cisplatin-induced acute kidney injury: a randomized non-inferiority trial protocol", "BMC")).toBe(true);
    expect(isNotNews("Tata Chemicals Shines at SATEA 2026, Wins Three Awards for Excellence", "Smestreet In")).toBe(true);
    expect(isNotNews("Magadi town feels the heat four months after Tata Chemicals closure", "Kbc Digital")).toBe(false);
    expect(isNotNews("Urea sales likely to rise 57pc MoM", "Business Recorder")).toBe(false);
  });
});

describe("2026-12-03 잘못 들어온 기사 규칙", () => {
  it("국내 무역 이슈: 농축산물 관세·인물 기사는 빼고, 운임 기사는 남긴다", async () => {
    const { matchesDomesticCategory } = await import("../_lib/collect");
    const { DOMESTIC_CATEGORIES } = await import("../_lib/keywords");
    const cat = (key: string) => DOMESTIC_CATEGORIES.find((c) => c.key === key)!;
    expect(matchesDomesticCategory("관세 깎아주고 끝?…정부, 농축산물 수입부터 판매까지 들여다본다", cat("import-regulation"))).toBe(false);
    expect(matchesDomesticCategory("정부, 내년 수입 원자재 관세 부담 낮춘다…88개 품목에 9,278억원 혜택", cat("import-regulation"))).toBe(true);
    expect(matchesDomesticCategory("[CEO와칭] 최원혁 HMM 대표, 연임으로 29조 투자 이어간다…해운 체질 개선 승부수", cat("logistics"))).toBe(false);
    expect(matchesDomesticCategory("컨테이너 운임 미주 항로 약세 지속…유럽·지중해는 반등", cat("logistics"))).toBe(true);
  });
  it("정부 발표: 유통물류 협력·유공자 포상은 빼고 할당관세는 남긴다", async () => {
    const { isGovTradeTitle } = await import("../_lib/collect");
    expect(isGovTradeTitle("한-몽골 유통물류 정책협력 첫발, K-유통·소비재 몽골 진출 길 넓힌다")).toBe(false);
    expect(isGovTradeTitle("무역구제 및 국내 산업피해 대응에 앞장선 유공자 포상")).toBe(false);
    expect(isGovTradeTitle("산업 경쟁력 강화 및 민생 안정을 위해 내년도 할당관세 추진")).toBe(true);
  });
  it("해외: 선거·팟캐스트·이사 후보 기사는 뺀다", async () => {
    const { isExcludedOverseas } = await import("../_lib/collect");
    expect(isExcludedOverseas("UP Election 2027 Ground Report: Moradabad Voters Seek Jobs, Fair Crop Prices", "Suspense Crime")).toBe(true);
    expect(isExcludedOverseas("The AgriNews AgriMinute podcast: Fertilizer drives record-high production costs", "Agrinews")).toBe(true);
    expect(isExcludedOverseas("Urea sales likely to rise 57pc MoM", "Business Recorder")).toBe(false);
  });
});

describe("번역 제목 금액·용어 표기 맞추기 (normalizeKoTitle, 2026-12-04)", () => {
  it("억 뒤 띄어쓰기와 '천만'을 한 가지로", async () => {
    const { normalizeKoTitle } = await import("../_lib/text");
    expect(normalizeKoTitle("AMUFERT와 14억 5천만 달러 금융 계약")).toBe("AMUFERT와 14억5,000만 달러 금융 계약");
    expect(normalizeKoTitle("앙골라 대형 비료공장, 14억5천만 달러 대출 확보")).toBe("앙골라 대형 비료공장, 14억5,000만 달러 대출 확보");
    expect(normalizeKoTitle("14억5,000만 달러")).toBe("14억5,000만 달러");
  });
  it("인산석고 '제산'(오역)을 '황산 제조'로", async () => {
    const { normalizeKoTitle } = await import("../_lib/text");
    expect(normalizeKoTitle("후베이이화, 인산석고 제산 프로젝트 추진")).toBe("후베이이화, 인산석고 황산 제조 프로젝트 추진");
  });
});
