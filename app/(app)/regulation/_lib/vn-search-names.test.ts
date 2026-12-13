import { describe, expect, it } from "vitest";
import { foldVi, viTitleHas } from "../_adapters/overseas/common";
import { REGULATION_ITEMS } from "./items";
import { itemOverseasTerms } from "./overseas-names";
import { congbaoAnnexHits, congbaoItemHits } from "./vn-congbao";

const items = REGULATION_ITEMS.map(item => ({ ...item, custom: false }));
const cases = [
  [14, "527-07-1", "Natri gluconat"],
  [23, "7722-76-1", "Monoamoni phosphat"],
  [26, "9004-32-4", "Natri carboxymethyl cellulose"],
  [27, "50-99-7", "Glucose"],
  [28, "9004-65-3", "Hydroxypropyl methylcellulose"],
] as const;

describe("베트남 기본 품목 검색", () => {
  it("회사 28종 모두 중복 없는 검색어를 갖는다", () => {
    expect(items).toHaveLength(28);
    for (const item of items) {
      const terms = itemOverseasTerms(item, "vi").map(foldVi);
      expect(terms.length).toBeGreaterThan(0);
      expect(new Set(terms).size).toBe(terms.length);
    }
  });

  it.each(cases)("품목 %i의 제목·부속표와 기존 CAS·HS 검색을 대조한다", (no, cas, name) => {
    const item = items.find(i => i.no === no)!;
    expect(item.cas).toBe(cas);
    expect(itemOverseasTerms(item, "vi")).toContain(name);
    const title = "Quy định về " + name.toUpperCase();
    expect(viTitleHas(title, name)).toBe(true);
    expect(congbaoItemHits(title, "", items).map(h => h.no)).toEqual([no]);
    for (const line of [title, cas, item.hs6]) {
      expect(congbaoAnnexHits([line], [item]).map(h => h.no)).toEqual([no]);
    }
  });

  it("약어·다른 인산염·다른 셀룰로오스·부분 문자열은 새 검색어에 걸리지 않는다", () => {
    const other = "MAP CMC HPMC diamoni phosphat kali dihydrogen phosphat hydroxyethyl cellulose glucoselike";
    for (const [, , name] of cases) expect(viTitleHas(other, name)).toBe(false);
    expect(viTitleHas("Phân MONOAMONI   PHOSPHAT", "Monoamoni phosphat")).toBe(true);
    expect(viTitleHas("URÊ", "ure")).toBe(true);
  });
});