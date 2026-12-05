import { describe, expect, it } from "vitest";
import { byQuote, changeText, mustPull, type DeliveryChange } from "../changes";

// 가짜 견적번호·주소만 쓴다.
const c = (over: Partial<DeliveryChange>): DeliveryChange => ({
  id: 1, receipt_id: 1, quote_no: "Q-1", apartment_name: "A-1", kind: "updated", kind_label: "내용 변경",
  changes: [{ field: "address_detail", label: "상세주소", before: "가상로 1", after: "가상로 1 2동" }],
  changed_by: null, created_at: "2099-01-01T00:00:00Z", updated_at: null, ...over,
});

describe("이력관리 변경 알림", () => {
  it("바뀐 칸을 한 줄로", () => {
    expect(changeText(c({}))).toBe("상세주소 가상로 1 → 가상로 1 2동");
    expect(changeText(c({ changes: [{ field: "mobile", label: "핸드폰", before: null, after: "010-0000-0000" }] }))).toBe("핸드폰 (없음) → 010-0000-0000");
    expect(changeText(c({ kind: "deleted", kind_label: "접수 삭제", changes: [] }))).toBe("접수 삭제");
  });
  it("발주 취소·삭제는 배차에서 빼야 한다", () => {
    expect(mustPull(c({ kind: "unordered" }))).toBe(true);
    expect(mustPull(c({ kind: "deleted" }))).toBe(true);
    expect(mustPull(c({ kind: "updated" }))).toBe(false);
    expect(mustPull(c({ kind: "ordered" }))).toBe(false);
  });
  it("견적번호별로 최근 것부터", () => {
    const m = byQuote([c({ id: 1 }), c({ id: 2, created_at: "2099-01-02T00:00:00Z" }), c({ id: 3, quote_no: "Q-2" })]);
    expect(m.get("Q-1")!.map((x) => x.id)).toEqual([2, 1]);
    expect(m.get("Q-2")!.length).toBe(1);
  });
});
