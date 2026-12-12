// 요약 카드: 무엇을 센 숫자인지, 0건이 "없음"인지 "모름"인지(2026-12-12)
import { describe, expect, it } from "vitest";
import { CARD_BASIS, cardHealth, overseasBasis } from "./card-health";

const T = "2026-12-12";
describe("카드 수집 상태", () => {
  it("정상 수집된 0건은 경고가 없다", () => expect(cardHealth({ count: 0, failed: [], lastSuccessDay: T, today: T })).toEqual({ known: true, warning: null, detail: "" }));
  it("실패한 출처가 있으면 0건이어도 빠진 건이 있을 수 있다고 알린다", () => {
    const h = cardHealth({ count: 0, failed: ["캐나다", "캐나다", "EU"], lastSuccessDay: T, today: T });
    expect(h.warning).toContain("수집 실패 2곳");
    expect(h.detail).toBe("캐나다, EU");
  });
  it("수집한 적이 없으면 0건이라고 하지 않는다", () => expect(cardHealth({ count: 0, failed: [], lastSuccessDay: null, today: T }).known).toBe(false));
  it("오늘 아직 안 돌았으면 어느 날까지인지 알린다", () => expect(cardHealth({ count: 2, failed: [], lastSuccessDay: "2026-12-11", today: T }).warning).toContain("2026-12-11"));
  it("알림 대상 0건·참고만 있는 경우를 글자로 나눈다", () => expect(overseasBasis(0, 2)).toBe("최근 7일 알림 대상 0건 · 참고 2건"));
  it("모든 카드에 기간이 적혀 있다", () => expect(Object.values(CARD_BASIS).every((t) => t.includes("최근 7일"))).toBe(true));
});
