// 환경설정(톱니바퀴) 뉴스 탭 값으로 뉴스 규칙을 덮는 계산을 확인한다 (2026-12-10 민지 요청).
import { describe, expect, it } from "vitest";
import { groupOverseasQueries } from "../_lib/collect";
import { applyNewsSettings, DEFAULT_RULES, type NewsSettingsProduct } from "../_lib/rules";

const base = (product: string): NewsSettingsProduct => {
  const p = DEFAULT_RULES.products.find((x) => x.ko === product)!;
  return { product, en: p.en, enabled: p.enabled, enTerms: p.enTerms, koQueries: p.koQueries, koExclude: p.koExclude ?? [], added: false };
};

describe("환경설정 뉴스 값 덮기", () => {
  it("값이 그대로면 규칙도 그대로", () => {
    const rules = applyNewsSettings(DEFAULT_RULES, [base("염화칼슘"), base("제설용 소금")]);
    expect(rules.activeProducts.map((p) => p.ko)).toEqual(DEFAULT_RULES.activeProducts.map((p) => p.ko));
    expect(rules.productWords).toEqual(DEFAULT_RULES.productWords);
  });

  it("품목을 끄면 사용 중 품목과 품목 단어에서 빠진다", () => {
    const rules = applyNewsSettings(DEFAULT_RULES, [{ ...base("염화칼슘"), enabled: false }]);
    expect(rules.activeProducts.some((p) => p.ko === "염화칼슘")).toBe(false);
    expect(rules.products.some((p) => p.ko === "염화칼슘")).toBe(true);
    expect(rules.productWords).not.toContain("calcium chloride");
  });

  it("검색어·제외어는 더하는 게 아니라 환경설정 목록으로 바뀐다", () => {
    const rules = applyNewsSettings(DEFAULT_RULES, [
      { ...base("제설용 소금"), enTerms: ["road salt"], koQueries: ["제설용 소금", "도로 제설"], koExclude: ["게임"] },
    ]);
    const p = rules.products.find((x) => x.ko === "제설용 소금")!;
    expect(p.enTerms).toEqual(["road salt"]);
    expect(p.koQueries).toEqual(["제설용 소금", "도로 제설"]);
    expect(p.koExclude).toEqual(["게임"]);
    // 끈 국내 검색어(제설제)는 제목 단어에서 빠지고, 켠 검색어(도로 제설)는 더해진다. 기본 제목 단어(제설염)는 남는다.
    expect(p.koTitleWords).not.toContain("제설제");
    expect(p.koTitleWords).toContain("도로 제설");
    expect(p.koTitleWords).toContain("제설염");
  });

  it("환경설정에서 더한 품목은 직원이 더한 품목처럼 들어온다", () => {
    const added: NewsSettingsProduct = {
      product: "샘플 품목", en: null, enabled: true, enTerms: ["sample chemical"], koQueries: [], koExclude: [], added: true,
    };
    const rules = applyNewsSettings(DEFAULT_RULES, [added]);
    const p = rules.activeProducts.find((x) => x.ko === "샘플 품목")!;
    expect(p.custom).toBe(true);
    expect(p.en).toBe("sample chemical");
    expect(p.koQueries).toEqual(["샘플 품목"]);
    expect(rules.productWords).toContain("sample chemical");
  });

  it("added 가 아닌 모르는 품목과 공통 제외어는 건드리지 않는다", () => {
    const rules = applyNewsSettings(DEFAULT_RULES, [{ ...base("염화칼슘"), product: "없는 품목" }]);
    expect(rules.products.length).toBe(DEFAULT_RULES.products.length);
    expect(rules.domesticExclude).toEqual(DEFAULT_RULES.domesticExclude);
    expect(rules.overseasExclude).toEqual(DEFAULT_RULES.overseasExclude);
  });

  it("해외 검색어를 모두 끈 품목은 해외 검색 묶음에 들어가지 않는다", () => {
    const rules = applyNewsSettings(DEFAULT_RULES, [{ ...base("염화칼슘"), enTerms: [] }]);
    const groups = groupOverseasQueries(rules.activeProducts);
    expect(groups.every((g) => !g.query.includes(" OR  ") && !g.query.endsWith(" OR ") && g.query.length > 0)).toBe(true);
    expect(groups.flatMap((g) => g.products).some((p) => p.ko === "염화칼슘")).toBe(false);
  });
});
