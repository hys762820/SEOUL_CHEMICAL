// 품목 여러 개 거르기 (2026-12-12 뉴스 10). 제목은 지어낸 것
import { describe, expect, it } from "vitest";
import type { NewsArticle } from "../_lib/collect";
import { findProducts, matchesProducts, productsLabel, toSelection } from "../_lib/product-filter";

const FILTERS = [
  { name: "요소", words: ["요소", "urea"], hs: ["3102.10"] },
  { name: "제설용 소금", words: ["제설용 소금"], hs: ["2501.00"] },
  { name: "CMC", words: ["cmc"], hs: ["3912.31"] },
];
const article = (title: string, more: Partial<NewsArticle> = {}) => ({ title, url: "https://example.com/1", publishedAt: "2026-12-01T00:00:00Z", ...more }) as NewsArticle;

describe("고른 품목 여러 개로 거르기", () => {
  const picked = ["요소", "제설용 소금"];
  it("고른 품목 중 하나라도 맞으면 보인다(제목 또는 저장된 품목)", () => {
    expect(matchesProducts(article("인도 요소 입찰"), picked, FILTERS)).toBe(true);
    expect(matchesProducts(article("제설용 소금 가격"), picked, FILTERS)).toBe(true);
    expect(matchesProducts(article("겨울 도로 관리", { product: "제설용 소금" }), picked, FILTERS)).toBe(true);
  });
  it("고르지 않은 품목의 기사는 뺀다", () => {
    expect(matchesProducts(article("CMC 수출 증가", { product: "CMC" }), picked, FILTERS)).toBe(false);
  });
  it("빈 목록은 전체 품목이라 거르지 않는다", () => {
    expect(matchesProducts(article("아무 기사"), [], FILTERS)).toBe(true);
  });
});

describe("고르기 창", () => {
  it("띄어쓰기·대소문자를 무시하고 이름이나 HS 로 찾는다", () => {
    expect(findProducts("제설용소금", FILTERS).map((p) => p.name)).toEqual(["제설용 소금"]);
    expect(findProducts(" c M c", FILTERS).map((p) => p.name)).toEqual(["CMC"]);
    expect(findProducts("3102", FILTERS).map((p) => p.name)).toEqual(["요소"]);
    expect(findProducts("391231", FILTERS).map((p) => p.name)).toEqual(["CMC"]);
    expect(findProducts("  ", FILTERS)).toHaveLength(3);
  });
  it("모두 고르면 전체 품목(빈 목록), 아니면 목록 순서대로", () => {
    expect(toSelection(["CMC", "요소", "제설용 소금"], FILTERS)).toEqual([]);
    expect(toSelection(["CMC", "요소"], FILTERS)).toEqual(["요소", "CMC"]);
  });
  it("단추 글자", () => {
    expect(productsLabel([])).toEqual({ name: "전체 품목", more: "" });
    expect(productsLabel(["요소"])).toEqual({ name: "요소", more: "" });
    expect(productsLabel(["요소", "CMC", "인산"])).toEqual({ name: "요소", more: "외 2" });
  });
});
