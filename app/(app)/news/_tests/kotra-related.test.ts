// KOTRA 탭 "화학 관련만"에 남는 기사 (2026-12-12 뉴스 9). 제목은 지어낸 것
import { describe, expect, it } from "vitest";
import type { NewsArticle } from "../_lib/collect";
import { isKotraCompanyRelated } from "../_lib/kotra-related";

const article = (title: string, industry?: string) =>
  ({ title, industry, url: "https://example.com/1", source: "kotra", publishedAt: "2026-12-01T00:00:00Z" }) as NewsArticle;

describe("화학 관련만", () => {
  it("제목에 회사 품목이 있으면 산업 분류가 화학이 아니어도 남긴다", () => {
    expect(isKotraCompanyRelated(article("베트남 글리세린 수출 확대", "농림수산"), ["글리세린"])).toBe(true);
  });
  it("제목에 품목이 없어도 산업 분류가 화학이면 남긴다", () => {
    expect(isKotraCompanyRelated(article("인도 포장 산업 동향", "석유·화학"), ["글리세린"])).toBe(true);
  });
  it("둘 다 아니면 뺀다", () => {
    expect(isKotraCompanyRelated(article("미국 화장품 박람회 참관기", "소비재"), ["글리세린"])).toBe(false);
    expect(isKotraCompanyRelated(article("미국 화장품 박람회 참관기"), ["글리세린"])).toBe(false);
  });
});
