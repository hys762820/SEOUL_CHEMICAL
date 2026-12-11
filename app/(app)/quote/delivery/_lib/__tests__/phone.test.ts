import { describe, expect, it } from "vitest";
import { callableNumber, smsNumber } from "../phone";

// 번호는 전부 가짜 (모양만 본다)

describe("전화번호 모양", () => {
  it.each([
    ["010-0000-1234", "01000001234"],
    ["061-000-0000", "0610000000"],
    ["02-000-0000", "020000000"],
    ["02-0000-0000", "0200000000"],
    ["031-0000-0000", "03100000000"],
    ["070-0000-0000", "07000000000"],
    ["0505-000-0000", "05050000000"],
    ["1588-0000", "15880000"],
  ])("걸 수 있음: %s", (v, want) => expect(callableNumber(v)).toBe(want));

  it.each([["010-0000"], ["061-00000-00000"], ["034-000-0000"], ["999-0000-0000"], ["관리실"], [""], [null], ["1234-0000"]])("걸 수 없음: %s", (v) => {
    expect(callableNumber(v)).toBeNull();
  });

  it("문자는 010만", () => {
    expect(smsNumber("010-0000-1234")).toBe("01000001234");
    expect(smsNumber("061-000-0000")).toBeNull();
    expect(smsNumber("070-0000-0000")).toBeNull();
    expect(smsNumber("011-000-0000")).toBeNull();
    expect(smsNumber("010-0000")).toBeNull();
  });
});
