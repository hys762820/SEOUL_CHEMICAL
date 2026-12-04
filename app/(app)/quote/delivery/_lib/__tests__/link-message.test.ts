import { describe, expect, it } from "vitest";
import { linkMessage } from "../driver-view";

// 가짜 이름·주소만 쓴다.
const base = { company: "회사", url: "https://example.test/d/abc", today: "2026-12-04" };

describe("기사 링크 문구", () => {
  it("오늘 배송이면 오늘", () => {
    expect(linkMessage({ ...base, driver: "김기사", deliveryDate: "2026-12-04" })).toBe(
      "[회사] 김기사 기사님 오늘 배송 노선입니다.\nhttps://example.test/d/abc\n(오늘 밤 만료)",
    );
  });
  it("내일이면 내일, 그 뒤는 날짜와 요일", () => {
    expect(linkMessage({ ...base, driver: "김기사", deliveryDate: "2026-12-05" })).toContain("내일 배송 노선입니다.");
    expect(linkMessage({ ...base, driver: "김기사", deliveryDate: "2026-12-07" })).toContain("(12/7(월) 밤 만료)");
  });
  it("이름 뒤 괄호 메모는 뺀다", () => {
    expect(linkMessage({ ...base, driver: "기사 1 (A 방면)", deliveryDate: "2026-12-04" })).toMatch(/^\[회사\] 기사 1 기사님 /);
  });
});
