// 이 파일은 중요도·꼭 볼 기사·비슷한 기사 합치기·설정 합치기 자동 테스트 역할을 한다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import { isRelated, pickBrief, pickImportant } from "../_lib/briefing";
import type { NewsArticle } from "../_lib/collect";
import { judgeImportance } from "../_lib/importance";
import { buildRules, DEFAULT_RULES, OVERSEAS_QUERY_MAX, overseasQuery } from "../_lib/rules";
import { cleanTitle, dedupeSimilar } from "../_lib/text";

const words = DEFAULT_RULES.productWords;

describe("중요도", () => {
  it.each([
    ["긴급", "중국, 요소 수출 통제 연장…국내 요소수 수급 비상"],
    ["긴급", "India imposes anti-dumping duty on caustic soda imports"],
    ["주의", "무역위, 중국산 PVC 수지에 최대 26% 반덤핑 관세 의결"],
    ["주의", "염화칼슘 가격 상승…제설제 확보 비상"],
    ["주의", "US bans exports of chips to China"],
    ["일반", "컨테이너 운임 지수 2주 연속 하락"],
    ["일반", "경기 광주시 탄벌동, 염화칼슘 2200개 제작…폭설 선제 대응"],
    ["일반", "Urban planning committee meets on Tuesday"], // "ban" 이 "urban" 에 걸리면 안 된다
  ])("%s: %s", (want, title) => {
    expect(judgeImportance(title, words)).toBe(want);
  });
});

/** 테스트용 기사 */
function article(title: string, importance: NewsArticle["importance"], publishedAt = "2026-11-30T00:00:00Z", url?: string): NewsArticle {
  return { source: "kotra", title, url: url ?? `https://example.com/${encodeURIComponent(title)}`, press: "KOTRA", publishedAt, importance };
}

describe("주요 소식: 긴급·주의 기사", () => {
  const items = [
    article("중국, 드론 수출통제 개편…완제품 통제 줄이고 핵심 부품은 신규 통제", "주의", "2026-11-13T00:00:00Z"),
    article("[기고] 美 자동차부품 수출을 위한 관세 리스크 점검", "주의", "2026-11-13T00:00:00Z"),
    article("[기고] 중국 화학 원료 수출 통제 대응 전략", "주의", "2026-11-12T00:00:00Z"),
    article("무역위, 중국산 S-PVC에 반덤핑 예비판정", "주의", "2026-11-27T00:00:00Z"),
    article("중국, 요소 수출 통제 연장", "긴급", "2026-11-20T00:00:00Z"),
    article("요소 공장 6곳 신설", "일반", "2026-11-30T00:00:00Z"),
  ];
  const picked = pickImportant(items, words).map((a) => a.title);

  it("회사 업무와 먼 기사(드론, 자동차부품)는 뺀다", () => {
    expect(picked.some((t) => t.includes("드론"))).toBe(false);
    expect(picked.some((t) => t.includes("자동차부품"))).toBe(false);
  });

  it("기고·칼럼은 화학 관련이어도 뺀다", () => {
    expect(picked.some((t) => t.startsWith("[기고]"))).toBe(false);
  });

  it("일반 기사는 넣지 않는다", () => {
    expect(picked).not.toContain("요소 공장 6곳 신설");
  });

  it("긴급이 먼저 온다", () => {
    expect(picked).toEqual(["중국, 요소 수출 통제 연장", "무역위, 중국산 S-PVC에 반덤핑 예비판정"]);
  });

  it("칸마다 4건까지", () => {
    const many = Array.from({ length: 10 }, (_, i) => article(`요소 수출 통제 소식 ${"가나다라마바사아자차"[i]}${i}번째 다른 내용 ${i * 7}`, "긴급"));
    expect(pickImportant(many, words).length).toBeLessThanOrEqual(4);
  });
});

describe("주요 소식: 빈 칸 채우기", () => {
  it("긴급·주의 기사가 먼저, 4건이 안 되면 남은 자리를 관련 최신 기사로 채운다", () => {
    const r = pickBrief([article("요소 공장 6곳 신설", "일반"), article("중국, 요소 수출 통제 연장", "긴급")], words);
    expect(r.fallback).toBe(false);
    expect(r.items.map((a) => a.title)).toEqual(["중국, 요소 수출 통제 연장", "요소 공장 6곳 신설"]);
  });

  it("긴급·주의가 없으면 회사 관련 최신 기사를 3건까지, 관련 없는 기사와 칼럼은 빼고", () => {
    const r = pickBrief(
      [
        article("뉴욕 홀리데이 마켓 개장", "일반", "2026-11-30T00:00:00Z"),
        article("요소 공장 6곳 신설", "일반", "2026-11-28T00:00:00Z"),
        article("[기고] 가성소다 시장 전망", "일반", "2026-11-29T00:00:00Z"),
        article("인산 가격 소폭 상승", "일반", "2026-11-29T00:00:00Z"),
      ],
      words,
    );
    expect(r.fallback).toBe(true);
    expect(r.items.map((a) => a.title)).toEqual(["인산 가격 소폭 상승", "요소 공장 6곳 신설"]);
  });
});

describe("비슷한 기사 합치기", () => {
  it("같은 보도자료를 조금씩 고쳐 쓴 기사는 하나만 남긴다", () => {
    const out = dedupeSimilar([
      { title: "어기구 의원, 화학물질관리법 개정안 대표발의" },
      { title: "어기구 의원, '화학물질관리법 일부개정법률안' 대표 발의" },
    ]);
    expect(out).toHaveLength(1);
  });

  it("제목은 다르지만 요약이 거의 같으면 하나만 남긴다", () => {
    const summary = "더불어민주당 어기구 의원은 25일 주유소 연료에 대한 중복규제를 줄이고 유해화학물질 취급자의 보호장구 미착용 제재 기준을 합리화하는 법안을 대표 발의했다";
    const out = dedupeSimilar([
      { title: "주유소 중복규제 푼다…어기구, 화학물질관리법 개정안 발의", summary },
      { title: "어기구, 주유소 '이중규제' 걷어낸다", summary: summary.replace("25일 ", "") },
    ]);
    expect(out).toHaveLength(1);
  });

  it("다른 소식은 합치지 않는다", () => {
    const out = dedupeSimilar([
      { title: "SCFI 3주 연속 하락…3503.78로 3개월 만에 최저" },
      { title: "부산항발 컨테이너 운임지수 2주째 하락…미주 노선 약세" },
      { title: "LG화학 中 톈진 PVC 설비 가동 중단" },
    ]);
    expect(out).toHaveLength(3);
  });
});

describe("화면 설정 합치기", () => {
  it("화면에서 더한 검색어·제외어와 켜고 끈 것이 기본값에 더해진다", () => {
    const rules = buildRules(
      [{ product: "가성소다", enabled: false, extraEnTerms: ["sodium hydroxide"], extraKoQueries: ["수산화나트륨 가격"], extraKoExclude: ["비누"] }],
      [{ id: 1, scope: "domestic", word: "화장품" }, { id: 2, scope: "overseas", word: "Skincare" }],
    );
    const p = rules.products.find((x) => x.ko === "가성소다")!;
    expect(p.enabled).toBe(false);
    expect(p.enTerms).toEqual(["caustic soda", "sodium hydroxide"]);
    expect(p.koQueries).toContain("수산화나트륨 가격");
    expect(p.koTitleWords).toContain("수산화나트륨 가격");
    expect(p.koExclude).toContain("비누");
    expect(rules.activeProducts.some((x) => x.ko === "가성소다")).toBe(false);
    expect(rules.domesticExclude).toContain("화장품");
    expect(rules.overseasExclude).toContain("skincare"); // 해외 제외어는 소문자로
  });

  it("기본 품목의 해외 검색어는 모두 100자 이하", () => {
    for (const p of DEFAULT_RULES.products) expect(overseasQuery(p).length).toBeLessThanOrEqual(OVERSEAS_QUERY_MAX);
  });
});

describe("제목 다듬기", () => {
  it("<b> 태그와 HTML 기호를 지운다", () => {
    expect(cleanTitle("[샘플] <b>화학 원료</b> &quot;반덤핑&quot; &middot; 관세&hellip;")).toBe('[샘플] 화학 원료 "반덤핑" · 관세…');
  });
});

describe("주요 소식: 정부 발표", () => {
  const gov = (title: string): NewsArticle => ({ ...article(title, "주의"), source: "gov", press: "산업통상부" });
  it("관세·반덤핑 같은 무역 조치는 화학 말이 없어도 관련 기사로 본다", () => {
    expect(isRelated(gov("산업 경쟁력 강화 및 민생 안정을 위해 내년도 할당관세 추진"), words)).toBe(true);
    expect(isRelated(gov("산업부, 美 301조 과잉생산 관세 대응 민관합동 TF 회의 개최"), words)).toBe(true);
  });
  it("화학·무역 조치와 상관없는 일반 산업 발표는 주요 소식에 넣지 않는다", () => {
    expect(isRelated(gov("선도기술 보유 외투기업과 국내 산학연 손잡고 첨단산업 공급망 키운다"), words)).toBe(false);
    expect(isRelated(gov("2026년 11월 수출입 동향"), words)).toBe(false);
  });
});

describe("KOTRA 회사 관련 판단", () => {
  const kotra = (title: string): NewsArticle => ({ ...article(title, "일반"), source: "kotra", press: "KOTRA 해외시장뉴스" });
  it('"소재"만 있는 산업 동향 기사는 회사 관련으로 보지 않는다', () => {
    expect(isRelated(kotra("미국 포장산업, 품목 전환 자동화와 친환경 소재가 화두"), words)).toBe(false);
  });
  it("품목·화학 말이 있으면 회사 관련", () => {
    expect(isRelated(kotra("글로벌 공급망 관점에서 살펴본 알제리 요소비료 산업"), words)).toBe(true);
    expect(isRelated(kotra("요르단, 인산염 가공·물류 투자로 산업 고도화 추진"), words)).toBe(true);
  });
});

describe("주요 소식: 국내·해외 공통", () => {
  it("같은 품목을 국내·해외가 함께 다루면 품목마다 국내·해외 최신 기사를 짝지어 최근 품목부터 2개", async () => {
    const { pickCommon } = await import("../_lib/briefing");
    const d = (title: string, product: string, at: string): NewsArticle => ({ ...article(title, "일반", at), category: product });
    const o = (title: string, product: string, at: string): NewsArticle => ({ ...article(title, "일반", at), product });
    const pairs = pickCommon(
      [d("요소수 수급 점검", "요소", "2026-12-01T00:00:00Z"), d("염화칼슘 비축 확대", "염화칼슘", "2026-12-02T00:00:00Z"), d("가성소다 가격", "가성소다", "2026-11-20T00:00:00Z")],
      [o("Urea prices rise", "요소", "2026-12-02T00:00:00Z"), o("Calcium chloride supply tight", "염화칼슘", "2026-11-30T00:00:00Z"), o("Potash output", "칼리", "2026-12-02T00:00:00Z")],
      ["요소", "염화칼슘", "가성소다"],
    );
    expect(pairs.map((p) => p.product)).toEqual(["요소", "염화칼슘"]);
    expect(pairs[0].domestic.title).toBe("요소수 수급 점검");
    expect(pairs[0].overseas.title).toBe("Urea prices rise");
  });
});

describe("직접 더한 품목", () => {
  it("설정 표에 기본 품목에 없는 이름이 있으면 새 품목으로 쓴다", () => {
    const rules = buildRules([
      { product: "황산나트륨", enabled: null, extraEnTerms: ["sodium sulfate"], extraKoQueries: [], extraKoExclude: [] },
    ]);
    const p = rules.products.find((x) => x.ko === "황산나트륨")!;
    expect(p).toMatchObject({ custom: true, enabled: true, en: "sodium sulfate", enTerms: ["sodium sulfate"], koTitleWords: ["황산나트륨"] });
    expect(rules.activeProducts.some((x) => x.ko === "황산나트륨")).toBe(true);
    expect(rules.productWords).toContain("sodium sulfate");
  });
});

describe("주요 소식: 공통 칸은 중요 기사끼리만", () => {
  it("가격·수급 같은 말이 없는 약한 기사는 짝짓지 않는다", async () => {
    const { pickCommon } = await import("../_lib/briefing");
    const d = (title: string, at: string): NewsArticle => ({ ...article(title, "일반", at), category: "제설용 소금" });
    const o = (title: string, titleKo: string): NewsArticle => ({ ...article(title, "일반", "2026-12-02T00:00:00Z"), titleKo, product: "제설용 소금" });
    const overseas = [o("Kentucky lawmakers weigh road salt costs ahead of winter weather", "켄터키주 의원들, 제설용 소금 비용 검토")];
    expect(pickCommon([d("청주시, 제설제 피해 막는 도로변 화단 방풍막 설치 완료", "2026-12-02T00:00:00Z")], overseas, ["제설용 소금"])).toEqual([]);
    expect(pickCommon([d("제설제 가격 급등…지자체 비축 비상", "2026-12-01T00:00:00Z")], overseas, ["제설용 소금"]).length).toBe(1);
  });
});

describe("같은 소식을 언론사마다 다른 제목으로 쓴 경우 (2026-12-03 실제 제목)", () => {
  it("같은 금액·물량 + 같은 업계 말이면 하나만 남긴다", () => {
    const titles = [
      "Afreximbank inks $1.45bn large-scale Urea production deal with AMUFERT",
      "Oil-rich African nation secures $1.45 billion loan for its largest non-oil industrial investment in history, a $2.6 billion fertiliser plant",
      "Large-Scale Angolan Fertilizer Plant Gets $1.45 Billion Loan",
      "Pupuk Indonesia and TOYO advance plans for 1.15 million-tonne urea plant in West Papua",
      "Pupuk Indonesia and TOYO Advance 1.15 Million Tonnes of Annual Urea Capacity in Fakfak, West Papua",
    ].map((title) => ({ title }));
    expect(dedupeSimilar(titles).map((t) => t.title)).toEqual([titles[0].title, titles[3].title]);
  });
  it("흔한 수(2 million)나 업계 말이 다르면 합치지 않는다", () => {
    const titles = [
      "Nutrien plans fertilizer sales boost of 2 million metric tons",
      "Farmers buy 2 million bags of fertilizer",
      "Port handles 1.45 billion in salt cargo",
      "Urea plant gets $1.45 billion loan",
    ].map((title) => ({ title }));
    expect(dedupeSimilar(titles)).toHaveLength(4);
  });
  it("중국어 기사도 같은 금액(亿)·업계 말이면 하나만 남긴다", () => {
    const titles = [
      "湖北宜化(000422.SZ)拟约14.45亿元投建综合利用200万吨/年磷石膏制硫酸项目",
      "14.45亿元大手笔！湖北宜化拟投建磷石膏制酸项目，投产后可年产80万吨硫酸并副产75万吨水泥熟料",
      "某公司拟投资14.45亿元建设物流园",
    ].map((title) => ({ title }));
    expect(dedupeSimilar(titles).map((t) => t.title)).toEqual([titles[0].title, titles[2].title]);
  });
  it("금액이 없어도 핵심 낱말이 4개 이상 겹치면 같은 소식으로 합친다 (2026-12-04 실제 제목)", () => {
    const titles = [
      "Painesville gets about a third of its ordered road salt after mine shutdown",
      "Painesville faces road salt shortage this winter due to Morton Salt mine closure",
      "Suez Canal Authority, Evergreen discuss restoring transit frequency",
      "Egypt: SCA, Evergreen Line's agent explore increasing vessel transits through Suez Canal",
      "Subsidised Urea Diversion Under Scanner As Fertiliser Subsidy Bill Soars",
      "Urea diversion concerns mount as India's fertiliser subsidy spending hits Rs 1.46 lakh crore",
    ].map((title) => ({ title }));
    expect(dedupeSimilar(titles).map((t) => t.title)).toEqual([titles[0].title, titles[2].title, titles[4].title]);
  });
  it("핵심 낱말이 3개 이하로 겹치면 다른 소식으로 둔다", () => {
    const titles = [
      "Nutrien plans fertilizer sales boost of 2 million metric tons",
      "Nutrien Targets 9% Boost in Potash Fertilizer Output by 2029",
      "Kentucky lawmakers weigh road salt costs ahead of winter weather",
      "Towns, businesses see major increase in price of rock salt this winter",
      "Faustina sale 'fits structural shift' in US ammonia market: analysts",
      "CF Industries to acquire Mosaic's Faustina ammonia facility in Louisiana for $600 million",
    ].map((title) => ({ title }));
    expect(dedupeSimilar(titles)).toHaveLength(6);
  });
  it("$780M · 780 mln 처럼 단위를 다르게 써도 같은 해운 소식이면 하나만 남긴다 (2026-12-04 실제 제목)", () => {
    const titles = [
      "Suez Canal revenue doubles to US$780M in November as traffic recovers",
      "Suez Canal Revenues Grow 105% To $780M In November Despite Regional Tensions",
      "Suez Canal revenues surge 105 pct to 780 mln USD in Nov.",
      "Container line posts $780M loss",
    ].map((title) => ({ title }));
    expect(dedupeSimilar(titles).map((t) => t.title)).toEqual([titles[0].title, titles[3].title]);
  });
});

describe("주요 소식이 많아질 때 (2026-12-03 팀 의견)", () => {
  it("limit 을 주면 4건을 넘어 그만큼까지 고른다 (화면은 4건 + 더 보기)", () => {
    const many = [
      "중국, 요소 수출 통제 연장", "인도 가성소다 반덤핑 관세 부과", "염화칼슘 공급 중단 우려", "베트남 인산 수출 금지",
      "미국 소다회 관세 인상", "황산 공장 가동 중단", "글리세린 수입 규제 강화", "제설제 품귀 현상",
      "암모니아 가격 급등에 비료 대란", "칼리 비료 수출 제한",
    ].map((t) => article(t, "긴급"));
    expect(pickBrief(many, words).items.length).toBeLessThanOrEqual(4);
    expect(pickBrief(many, words, { limit: 10 }).items.length).toBeGreaterThan(4);
    expect(pickBrief(many, words, { limit: 10 }).items.length).toBeLessThanOrEqual(10);
  });
});
