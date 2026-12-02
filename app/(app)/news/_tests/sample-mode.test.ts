// 이 파일은 API 키가 없을 때 "샘플 구현"으로 뉴스 화면에 필요한 기사가 모두 만들어지는지 확인하는 자동 테스트 역할을 한다.
// 회사 규칙: API 키가 없으면 샘플 구현이 동작해야 한다. (처음 받아서 켠 사람이 보는 화면)
// 키를 지운 채로 각 연결을 고르고, 실제 수집과 같은 계산(fetch…)을 샘플에 돌려 본다.
// 실행: npm test

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getFinlightAdapter } from "../_adapters/finlight";
import { getKotraNewsAdapter } from "../_adapters/kotra";
import { getKotraMarketAdapter } from "../_adapters/kotra-market";
import { getNaverNewsAdapter } from "../_adapters/naver-news";
import { getNewsChat } from "../_adapters/news-chat";
import { getNewsDataAdapter } from "../_adapters/newsdata";
import { getTitleTranslator } from "../_adapters/translator";
import { fetchChineseNews, fetchDomestic, fetchKotra, fetchOverseas, fetchOverseasTrade } from "../_lib/collect";
import { DEFAULT_RULES } from "../_lib/rules";

const KEYS = ["DATA_GO_KR_KEY", "NAVER_CLIENT_ID", "NAVER_CLIENT_SECRET", "NEWSDATA_API_KEY", "ANTHROPIC_API_KEY", "FINLIGHT_API_KEY"];

describe("API 키가 없을 때 (샘플 모드)", () => {
  beforeAll(() => {
    for (const k of KEYS) vi.stubEnv(k, "");
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("모든 연결이 샘플을 고른다", () => {
    expect(getNaverNewsAdapter().mode).toBe("sample");
    expect(getNewsDataAdapter().mode).toBe("sample");
    expect(getKotraMarketAdapter().mode).toBe("sample");
    expect(getKotraNewsAdapter().mode).toBe("sample");
    expect(getNewsChat().mode).toBe("sample");
    expect(getFinlightAdapter().mode).toBe("sample");
  });

  it("국내 뉴스: 품목 뉴스와 무역 이슈가 만들어진다", async () => {
    const { issues, products } = await fetchDomestic(getNaverNewsAdapter(), DEFAULT_RULES);
    expect(products.flatMap((g) => g.articles).length).toBeGreaterThan(0);
    expect(issues.flatMap((g) => g.articles).length).toBeGreaterThan(0);
  });

  it("해외 뉴스: 품목 기사와 무역 이슈가 만들어지고 제목이 번역된다", async () => {
    const warnings: string[] = [];
    const products = await fetchOverseas(getNewsDataAdapter(), (m) => warnings.push(m), DEFAULT_RULES);
    const trade = await fetchOverseasTrade(getNewsDataAdapter(), (m) => warnings.push(m), DEFAULT_RULES);
    expect(products.length).toBeGreaterThan(0);
    expect(trade.length).toBeGreaterThan(0);
    const chinese = await fetchChineseNews(getNewsDataAdapter(), (m) => warnings.push(m), DEFAULT_RULES);
    expect(chinese.map((a) => a.product)).toContain("요소"); // 중국 원문 뉴스 샘플
    expect(warnings).toEqual([]);
    const ko = await getTitleTranslator().translate(products.map((a) => a.title));
    expect(ko.length).toBe(products.length);
  });

  it("KOTRA: 4개 나라 기사, 다른 나라 품목 기사, 단신속보가 모두 들어온다", async () => {
    const warnings: string[] = [];
    const found = await fetchKotra(getKotraMarketAdapter(), getKotraNewsAdapter(), DEFAULT_RULES, (m) => warnings.push(m));
    expect(warnings).toEqual([]);
    expect(found.some((a) => a.press === "KOTRA 해외시장뉴스" && a.country === "중국")).toBe(true);
    expect(found.some((a) => a.country === "샘플국" && a.title.includes("요소비료"))).toBe(true); // 품목 이름 검색
    expect(found.some((a) => a.press === "KOTRA 단신속보")).toBe(true); // 속보 표시가 붙는 기사
    expect(new Set(found.map((a) => a.url)).size).toBe(found.length); // 같은 기사가 두 번 들어오지 않는다
  });

  it("뉴스에게 묻기: 모의 답변이 온다", async () => {
    const answer = await getNewsChat().ask({ instructions: "", context: "", history: [], question: "요소 소식", allowedDomains: [] });
    expect(answer.text).toContain("모의");
  });
});
