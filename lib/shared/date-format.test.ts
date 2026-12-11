import { describe, expect, it } from "vitest";
import { formatCollectedAt, formatDate, formatDateRange, formatDateTime, formatDateWeekday } from "./date-format";

describe("formatDate", () => {
  it("Date·ISO·YYYY-MM-DD를 모두 YYYY-MM-DD로", () => {
    expect(formatDate(new Date("2026-12-11T06:00:00Z"))).toBe("2026-12-11");
    expect(formatDate("2026-12-11T06:00:00+00:00")).toBe("2026-12-11");
    expect(formatDate("2026-12-11")).toBe("2026-12-11");
    expect(formatDate(Date.UTC(2026, 11, 11, 6))).toBe("2026-12-11");
  });

  it("자정 근처 UTC 값은 서울 날짜로 (하루 밀림 없음)", () => {
    // UTC 15:00 = 서울 다음 날 00:00
    expect(formatDate("2026-12-10T15:00:00Z")).toBe("2026-12-11");
    // UTC 14:59 = 서울 23:59, 같은 날
    expect(formatDate("2026-12-10T14:59:00Z")).toBe("2026-12-10");
    // 해가 바뀌는 때
    expect(formatDate("2026-12-31T15:30:00Z")).toBe("2027-01-01");
  });

  it("YYYY-MM-DD 글자는 UTC로 읽지 않는다", () => {
    expect(formatDate("2027-01-01")).toBe("2027-01-01");
    expect(formatDateWeekday("2026-12-14")).toBe("2026-12-14 (월)");
  });

  it("값이 없거나 읽을 수 없으면 -", () => {
    expect(formatDate(null)).toBe("-");
    expect(formatDate(undefined)).toBe("-");
    expect(formatDate("")).toBe("-");
    expect(formatDate("not a date")).toBe("-");
    expect(formatDate("2026-02-30")).toBe("-");
  });
});

describe("formatDateTime", () => {
  it("24시간, 초 없음, 서울 시간", () => {
    expect(formatDateTime("2026-12-11T06:00:59Z")).toBe("2026-12-11 15:00");
    expect(formatDateTime("2026-12-10T15:05:00Z")).toBe("2026-12-11 00:05");
    expect(formatDateTime("2026-12-11T23:30:00+09:00")).toBe("2026-12-11 23:30");
  });

  it("시간대 없는 시각은 서울 시각 그대로", () => {
    expect(formatDateTime("2026-12-07 11:11")).toBe("2026-12-07 11:11");
    expect(formatDateTime("2026-12-07T11:11:30")).toBe("2026-12-07 11:11");
  });

  it("날짜만 있으면 날짜만", () => {
    expect(formatDateTime("2026-12-11")).toBe("2026-12-11");
  });
});

describe("formatDateWeekday", () => {
  it("요일은 서울 날짜 기준", () => {
    expect(formatDateWeekday("2026-12-10T15:00:00Z")).toBe("2026-12-11 (금)");
  });
});

describe("formatCollectedAt", () => {
  it("마지막 수집 YYYY-MM-DD HH:MM", () => {
    expect(formatCollectedAt("2026-12-11T06:00:00Z")).toBe("마지막 수집 2026-12-11 15:00");
    expect(formatCollectedAt("2026-12-11")).toBe("마지막 수집 2026-12-11");
    expect(formatCollectedAt(null)).toBe("-");
  });
});

describe("formatDateRange", () => {
  it("YYYY-MM-DD ~ YYYY-MM-DD", () => {
    expect(formatDateRange("2026-11-11", new Date("2026-12-10T15:00:00Z"))).toBe("2026-11-11 ~ 2026-12-11");
    expect(formatDateRange(null, null)).toBe("-");
  });
});
