import { describe, expect, it } from "vitest";
import { clock12, koWindowLabel, parseClock, parseDigitsClock, parseHalfClock, parseRangeText, windowText, exactAt, exactWindow } from "../time-window";

describe("직접 적은 시각", () => {
  it("여러 모양을 알아본다", () => {
    expect(parseClock("9")).toBe(540);
    expect(parseClock("09")).toBe(540);
    expect(parseClock("930")).toBe(570);
    expect(parseClock("9:30")).toBe(570);
    expect(parseClock("14:00")).toBe(840);
    expect(parseClock("1430")).toBe(870);
    expect(parseClock("9시")).toBe(540);
    expect(parseClock("9시 30분")).toBe(570);
  });
  it("빈 칸은 null, 이상한 값은 undefined", () => {
    expect(parseClock(" ")).toBeNull();
    expect(parseClock("25")).toBeUndefined();
    expect(parseClock("9:75")).toBeUndefined();
    expect(parseClock("아침")).toBeUndefined();
  });
});


describe("오전·오후 칸", () => {
  it("1~5 는 오후, 6~11 은 오전, 12 는 낮", () => {
    expect(parseHalfClock("2")).toBe(14 * 60);
    expect(parseHalfClock("5:30")).toBe(17 * 60 + 30);
    expect(parseHalfClock("9")).toBe(9 * 60);
    expect(parseHalfClock("12")).toBe(12 * 60);
    expect(parseHalfClock("930")).toBe(9 * 60 + 30);
  });
  it("말하듯 적어도 된다", () => {
    expect(parseHalfClock("오후 2시")).toBe(14 * 60);
    expect(parseHalfClock("오전 7시")).toBe(7 * 60);
    expect(parseHalfClock("2시 반")).toBe(14 * 60 + 30);
    expect(parseHalfClock("14:00")).toBe(14 * 60);
  });
  it("까지는 부터보다 이르면 12시간 뒤로", () => {
    expect(parseHalfClock("6", 14 * 60)).toBe(18 * 60);
    expect(parseHalfClock("11", 9 * 60)).toBe(11 * 60);
  });
  it("빈 칸·이상한 값", () => {
    expect(parseHalfClock("")).toBeNull();
    expect(parseHalfClock("아침")).toBeUndefined();
  });
  it("보이는 글자", () => {
    expect(clock12(14 * 60 + 30)).toBe("2:30");
    expect(koWindowLabel({ from: 540, to: 720 })).toBe("오전 9시~12시");
    expect(koWindowLabel({ from: 840, to: 960 })).toBe("오후 2시~4시");
    expect(koWindowLabel({ from: 600, to: 870 })).toBe("오전 10시~오후 2시 30분");
    expect(koWindowLabel({ from: 840, to: null })).toBe("오후 2시 이후");
    expect(koWindowLabel({ from: null, to: 660 })).toBe("오전 11시까지");
  });
});

describe("직접 적기 한 칸", () => {
  it("범위·한쪽만", () => {
    expect(parseRangeText("925~1130")).toEqual({ from: 9 * 60 + 25, to: 11 * 60 + 30 });
    expect(parseRangeText("9:25-11:30")).toEqual({ from: 565, to: 690 });
    expect(parseRangeText("2시~4시 반")).toEqual({ from: 840, to: 990 });
    expect(parseRangeText("925")).toEqual({ from: 565, to: null });
    expect(parseRangeText("~11")).toEqual({ from: null, to: 660 });
    expect(parseRangeText("10~2")).toEqual({ from: 600, to: 840 });
  });
  it("빈 칸·이상한 값", () => {
    expect(parseRangeText("")).toBeNull();
    expect(parseRangeText("아침~")).toBeUndefined();
    expect(parseRangeText("1~2~3")).toBeUndefined();
  });
});

describe("오전·오후 + 숫자만", () => {
  it("숫자만 적으면 시:분으로", () => {
    expect(parseDigitsClock("9", "am")).toBe(540);
    expect(parseDigitsClock("930", "am")).toBe(570);
    expect(parseDigitsClock("1130", "am")).toBe(690);
    expect(parseDigitsClock("230", "pm")).toBe(870);
    expect(parseDigitsClock("12", "pm")).toBe(720);
    expect(parseDigitsClock("1430", "am")).toBe(870);
    expect(parseDigitsClock("", "am")).toBeNull();
    expect(parseDigitsClock("975", "am")).toBeUndefined();
  });
  it("표시는 24시간", () => {
    expect(windowText({ from: 570, to: 870 })).toBe("09:30 ~ 14:30");
    expect(windowText({ from: 570, to: null })).toBe("09:30 ~");
    expect(windowText({ from: null, to: 690 })).toBe("~ 11:30");
  });
});

describe("딱 그 시간", () => {
  it("앞뒤 30분 창으로 저장하고, 표시는 가운데 시각", () => {
    expect(exactWindow(780)).toEqual({ from: 750, to: 810, exact: true });
    expect(exactAt({ from: 750, to: 810, exact: true })).toBe(780);
    // 그냥 9:00~10:00 은 딱이 아니다
    expect(exactAt({ from: 540, to: 600 })).toBeNull();
    expect(windowText({ from: 540, to: 600 })).toBe("09:00 ~ 10:00");
    expect(windowText(exactWindow(780))).toBe("13:00 딱 (±30분)");
  });
});
