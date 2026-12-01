// 이 파일은 코드 점검에서 찾은 문제가 다시 생기지 않는지 확인하는 자동 테스트 역할을 한다.
//   - 브리핑에서 네이버 기사 순서를 바꾸지 않는다
//   - 해외 제외어는 낱말 단위로 본다 ("ban" 이 "urban" 에 걸리지 않게)
//   - 요청 하나가 실패해도 그 출처에서 받은 다른 기사는 버리지 않는다 (네이버, KOTRA)
// 실행: npm test

import { describe, expect, it } from "vitest";
import type { KotraNewsAdapter } from "../_adapters/kotra";
import type { KotraMarketAdapter } from "../_adapters/kotra-market";
import type { NaverNewsAdapter, NaverNewsItem } from "../_adapters/naver-news";
import { pickImportant } from "../_lib/briefing";
import { fetchDomestic, fetchKotra, isExcludedOverseas, type NewsArticle } from "../_lib/collect";
import { DEFAULT_RULES, OVERSEAS_QUERY_MAX, overseasQueryLengthWith } from "../_lib/rules";

const words = DEFAULT_RULES.productWords;

describe("브리핑의 네이버 기사 순서", () => {
  it("keepOrder 면 받은 순서 그대로 (중요도·날짜로 다시 줄 세우지 않음)", () => {
    const a = (title: string, importance: NewsArticle["importance"], publishedAt: string): NewsArticle => ({
      source: "naver",
      title,
      url: `https://example.com/${encodeURIComponent(title)}`,
      press: "example.com",
      publishedAt,
      importance,
    });
    const items = [
      a("중국산 PVC 반덤핑 예비판정", "주의", "2026-11-20T00:00:00Z"),
      a("중국, 요소 수출 통제 연장", "긴급", "2026-11-28T00:00:00Z"),
    ];
    expect(pickImportant(items, words, { keepOrder: true }).map((x) => x.title)).toEqual([
      "중국산 PVC 반덤핑 예비판정",
      "중국, 요소 수출 통제 연장",
    ]);
    // 네이버가 아닌 칸은 긴급 먼저
    expect(pickImportant(items, words).map((x) => x.title)[0]).toBe("중국, 요소 수출 통제 연장");
  });
});

describe("해외 제외어는 낱말 단위", () => {
  it('"ban" 은 "urban" 에 걸리지 않지만 "ban" 에는 걸린다', () => {
    expect(isExcludedOverseas("Urban fertilizer demand rises", "News", ["ban"])).toBe(false);
    expect(isExcludedOverseas("India lifts ban on urea exports", "News", ["ban"])).toBe(true);
  });

  it('"forecast" 는 "forecasts" 에도 걸린다 (앞부분이 맞으면)', () => {
    expect(isExcludedOverseas("Urea market forecasts 2030", "News")).toBe(true);
  });
});

describe("요청 하나가 실패해도 받은 기사는 살린다", () => {
  it("네이버 검색어 하나가 실패해도 다른 검색어 기사는 남는다", async () => {
    const recent = new Date().toISOString();
    const naver: NaverNewsAdapter = {
      mode: "real",
      async search(query) {
        if (query === "할당관세 원료") throw new Error("시간 초과");
        if (query !== "중국산 반덤핑") return [];
        const item: NaverNewsItem = {
          title: "무역위, 중국산 PVC 수지에 반덤핑 관세 의결…화학업계 촉각",
          originalLink: "https://example.com/a",
          naverLink: "https://n.news.example.com/a",
          description: "",
          publishedAt: recent,
          press: "example.com",
        };
        return [item];
      },
    };
    const warnings: string[] = [];
    const { issues } = await fetchDomestic(naver, DEFAULT_RULES, (m) => warnings.push(m));
    expect(issues.find((g) => g.label === "수입 규제·관세")!.articles).toHaveLength(1);
    expect(warnings.some((w) => w.includes("할당관세 원료"))).toBe(true);
  });

  it("KOTRA 단신속보가 실패해도 해외시장뉴스는 남는다", async () => {
    const market: KotraMarketAdapter = {
      mode: "real",
      searchTitle: async () => ({ items: [], totalCount: 0 }),
      async listByCountry(country) {
        if (country !== "중국") return { items: [], totalCount: 0 };
        return {
          items: [{ title: "중국 가성소다 산업 동향", country: "중국", publishedAt: new Date().toISOString(), link: "https://example.com/k", industry: "화학", infoType: "경제·무역" }],
          totalCount: 1,
        };
      },
    };
    const short: KotraNewsAdapter = {
      mode: "real",
      async listLatestByCountry() {
        throw new Error("인증키 오류 (활용신청 전)");
      },
    };
    const warnings: string[] = [];
    const found = await fetchKotra(market, short, DEFAULT_RULES, (m) => warnings.push(m));
    expect(found.map((a) => a.title)).toEqual(["중국 가성소다 산업 동향"]);
    expect(warnings.some((w) => w.includes("단신속보"))).toBe(true);
  });

  it("KOTRA 단신속보는 나라마다 따로 받고, 30일 지난 것과 다른 나라 것은 뺀다", async () => {
    const market: KotraMarketAdapter = {
      mode: "real",
      listByCountry: async () => ({ items: [], totalCount: 0 }),
      searchTitle: async () => ({ items: [], totalCount: 0 }),
    };
    const asked: string[] = [];
    const now = new Date().toISOString();
    const short: KotraNewsAdapter = {
      mode: "real",
      async listLatestByCountry(country) {
        asked.push(country);
        if (country !== "중국") return { items: [], totalCount: 0 };
        return {
          items: [
            { title: "[중국] 새 소식", country: "중국", publishedAt: now, link: "https://example.com/1" },
            { title: "[중국] 오래된 소식", country: "중국", publishedAt: "2026-01-01T00:00:00Z", link: "https://example.com/2" },
            { title: "[라오스] 라오스-[중국] 철도", country: "라오스", publishedAt: now, link: "https://example.com/3" },
          ],
          totalCount: 3,
        };
      },
    };
    const found = await fetchKotra(market, short, DEFAULT_RULES);
    expect(asked).toEqual(["중국", "인도", "베트남", "미국"]);
    expect(found.map((a) => [a.title, a.press])).toEqual([["[중국] 새 소식", "KOTRA 단신속보"]]);
  });

  it("KOTRA 해외시장뉴스는 품목 이름으로 모든 나라를 찾고, 제목에 품목 단어가 실제로 있는 기사만 남긴다", async () => {
    const asked: string[] = [];
    const now = new Date().toISOString();
    const item = (title: string, country: string) => ({ title, country, publishedAt: now, link: `https://example.com/${encodeURIComponent(title)}`, industry: "화학", infoType: "경제·무역" });
    const market: KotraMarketAdapter = {
      mode: "real",
      listByCountry: async () => ({ items: [], totalCount: 0 }),
      async searchTitle(word) {
        asked.push(word);
        if (word !== "요소") return { items: [], totalCount: 0 };
        // "요소"로 찾으면 "핵심 요소" 같은 다른 뜻 기사도 온다
        return { items: [item("글로벌 공급망 관점에서 살펴본 알제리 요소비료 산업", "알제리"), item("수출 성공의 핵심 요소", "독일")], totalCount: 2 };
      },
    };
    const short: KotraNewsAdapter = { mode: "real", listLatestByCountry: async () => ({ items: [], totalCount: 0 }) };
    const found = await fetchKotra(market, short, DEFAULT_RULES);
    expect(asked).toContain("요소");
    expect(asked).toContain("비료");
    expect(found.map((a) => [a.title, a.country])).toEqual([["글로벌 공급망 관점에서 살펴본 알제리 요소비료 산업", "알제리"]]);
  });
});

describe("해외 검색어 100자 제한", () => {
  const product = DEFAULT_RULES.products.find((p) => p.ko === "황산암모늄")!;
  it("짧은 말 하나는 더할 수 있다", () => {
    expect(overseasQueryLengthWith(product, "ammonium sulphate fertilizer")).toBeLessThanOrEqual(OVERSEAS_QUERY_MAX);
  });
  it("여러 개를 더해 100자를 넘으면 막힌다", () => {
    const longer = { ...product, enTerms: [...product.enTerms, "ammonium sulphate fertilizer price"] };
    expect(overseasQueryLengthWith(longer, "ammonium sulphate granular grade")).toBeGreaterThan(OVERSEAS_QUERY_MAX);
  });
});
