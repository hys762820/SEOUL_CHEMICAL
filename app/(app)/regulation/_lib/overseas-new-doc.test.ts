// 111단계: "새 해외 문서" 판단(카드·카드를 눌러 가는 목록 ?new=1·메일이 같이 씀). DB 를 쓰지 않는다.
import { describe, expect, it } from "vitest";
import { isNewOverseasDoc } from "./overseas-new-doc";
import { parseView, viewHref, SCREEN_CARD_LINKS } from "../_components/view";

const ctx = { hiddenBis: new Set([77]), vanbanNos: new Set(["12/2026/TT-BCT".replace(/[^A-Z0-9]/gi, "").toUpperCase()]) };

describe("isNewOverseasDoc", () => {
  it("보통 줄(품목이 걸린 새 문서)은 센다", () => {
    expect(isNewOverseasDoc({ id: 1, source: "jp-egov", item_nos: [10], matched_terms: ["塩化マグネシウム"] }, ctx)).toBe(true);
    expect(isNewOverseasDoc({ id: 2, source: "vn-vanban", item_nos: [], matched_terms: ["hóa chất"] }, ctx)).toBe(true);
  });
  it("화학 전반 줄(58단계)은 세지 않는다", () => {
    expect(isNewOverseasDoc({ id: 3, source: "vn-congbao", item_nos: [], matched_terms: ["화학 전반", "본문 확인: 품목 없음"] }, ctx)).toBe(false);
  });
  it("인도 BIS 겹침 줄은 세지 않는다", () => {
    expect(isNewOverseasDoc({ id: 77, source: "in-bis", item_nos: [2], matched_terms: ["urea"] }, ctx)).toBe(false);
  });
  it("vn-vanban 에 같은 번호가 있는 전자관보 줄은 세지 않는다(목록과 같은 규칙)", () => {
    expect(isNewOverseasDoc({ id: 4, source: "vn-congbao", doc_type: "12/2026/TT-BCT · Thông tư", item_nos: [5], matched_terms: ["natri hydroxit"] }, ctx)).toBe(false);
    expect(isNewOverseasDoc({ id: 5, source: "vn-congbao", doc_type: "13/2026/TT-BCT · Thông tư", item_nos: [5], matched_terms: ["natri hydroxit"] }, ctx)).toBe(true);
  });
  it("참고 줄(베트남 초안 기준 등록 = 12/11 카드 2 · 목록 3 의 원인)은 세지 않는다", () => {
    expect(isNewOverseasDoc({ id: 490, source: "vn-chinhphu-draft", item_nos: [], matched_terms: ["화학 규제 관련", "dược điển", "품목 확인 필요", "기준 등록"] }, ctx)).toBe(false);
  });
});

describe("카드 링크는 새 문서만(?new=1)", () => {
  it("맨 위 카드·홈 카드 주소에 new=1, 해외 탭에서만 읽고, 지우면 빠진다", () => {
    const card = SCREEN_CARD_LINKS.find((c) => c.key === "overseas")!;
    const href = viewHref(parseView({}), card.link);
    expect(href).toBe("/regulation?tab=overseas&period=7&new=1");
    const v = parseView({ tab: "overseas", period: "7", new: "1" });
    expect(v.newOnly).toBe(true);
    expect(viewHref(v, { newOnly: false })).toBe("/regulation?tab=overseas&period=7");
    expect(parseView({ new: "1" }).newOnly).toBe(false); // 다른 탭에서는 쓰지 않음
  });
});
