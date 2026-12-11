// 111단계: "화학물질 전반" 줄 판단과 말(목록·상세·메일). DB·메일을 쓰지 않는다.
import { describe, expect, it } from "vitest";
import { ALL_CHEM, ALL_CHEM_DETAIL, ALL_CHEM_NOTE, isAllChemRow } from "./all-chem-view";
import { buildRegulationAlert } from "./alert";

describe("isAllChemRow", () => {
  it("후생성·대만 화학물질관리서·영국 HSE·캐나다의 품목 없는 줄", () => {
    for (const source of ["jp-mhlw", "tw-cha", "uk-hse", "ca-justice"]) {
      expect(isAllChemRow({ source, itemNos: [], matchedTerms: [] })).toBe(true);
      expect(isAllChemRow({ source, itemNos: [5], matchedTerms: [] })).toBe(false); // 품목이 걸리면 품목 줄
    }
  });
  it("대만 화학물질관리서 기준 등록 줄도(예전엔 '없음(참고 동향)' + KOTRA 설명)", () => {
    expect(isAllChemRow({ source: "tw-cha", itemNos: [], matchedTerms: ["화학물질 전반", "기준 등록"] })).toBe(true);
  });
  it("화학 규제로 걸린 베트남 초안, 인도 규칙 이름으로만 걸린 줄", () => {
    expect(isAllChemRow({ source: "vn-chinhphu-draft", itemNos: [], matchedTerms: ["화학 규제 관련"], draft: true })).toBe(true);
    expect(isAllChemRow({ source: "vn-chinhphu-draft", itemNos: [], matchedTerms: ["화학 규제 관련", "품목 확인 필요"], draft: true })).toBe(false); // "확인 필요"
    expect(isAllChemRow({ source: "in-egazette", itemNos: [], matchedTerms: ["MSIHC 규칙"] })).toBe(true);
  });
  it("그 밖의 품목 없는 줄(KOTRA 무관 글, 규제 단어만 걸린 베트남 문서)은 아니다", () => {
    expect(isAllChemRow({ source: "kr-kotra-cn", itemNos: [], matchedTerms: [] })).toBe(false);
    expect(isAllChemRow({ source: "vn-vanban", itemNos: [], matchedTerms: ["hóa chất"] })).toBe(false);
  });
  it("말: 목록 '화학물질 전반', 상세 '화학물질 전반(참고)' + 설명", () => {
    expect([ALL_CHEM, ALL_CHEM_DETAIL]).toEqual(["화학물질 전반", "화학물질 전반(참고)"]);
    expect(ALL_CHEM_NOTE).toBe("우리 품목 이름은 없지만 화학물질 전반에 적용되는 규제라 참고로 보여 드려요. 품목을 추가하면 해당 품목과 다시 맞춰 봐요.");
  });
});

describe("메일 새 해외 문서 줄", () => {
  const mail = (allChem: boolean) =>
    buildRegulationAlert({
      changes: [],
      failures: [],
      date: "2026-12-11",
      to: ["a-1@example.invalid"],
      overseasDocs: [{ country: "캐나다", items: [], title: "Canadian Environmental Protection Act, 1999", kind: "법령 개정", url: "https://example.invalid/", allChem }],
    });
  it("화학물질 전반 줄은 화면과 같은 말", () => {
    expect(mail(true)?.text).toContain("화학물질 전반에 적용되는 문서가 새로 나왔습니다(우리 품목 이름은 없음, 참고).");
  });
  it("그 밖의 품목 없는 줄은 예전 말", () => {
    expect(mail(false)?.text).toContain("우리 품목 없이 규제 단어로 걸린 문서가 새로 나왔습니다.");
  });
});
