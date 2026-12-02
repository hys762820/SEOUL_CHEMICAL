import { describe, expect, it } from "vitest";
import { parseOpinetDiesel } from "../../_adapters/fuel/opinet";
import { tripFuel } from "../fuel-cost";

// 가짜 응답·가격만 쓴다 (오피넷 응답 모양만 따름).
const sample = {
  RESULT: {
    OIL: [
      { TRADE_DT: "20990101", PRODCD: "B027", PRODNM: "보통휘발유", PRICE: "1700.12", DIFF: "+1.00" },
      { TRADE_DT: "20990101", PRODCD: "C004", PRODNM: "실내등유", PRICE: "1300.00", DIFF: "0" },
      { TRADE_DT: "20990101", PRODCD: "D047", PRODNM: "자동차용경유", PRICE: "1555.55", DIFF: "-2.5" },
    ],
  },
};

describe("오늘 경유가 (오피넷 응답 읽기)", () => {
  it("경유(D047) 줄을 찾아 원 단위로", () => {
    expect(parseOpinetDiesel(sample)).toMatchObject({ dieselWon: 1556, date: "2099-01-01", diffWon: -2.5, live: true });
  });
  it("코드가 없으면 이름으로 찾고, 등유는 고르지 않는다", () => {
    const noCode = { RESULT: { OIL: sample.RESULT.OIL.map((r) => ({ ...r, PRODCD: undefined })) } };
    expect(parseOpinetDiesel(noCode)?.dieselWon).toBe(1556);
  });
  it("모양이 다르거나 키 오류면 null", () => {
    expect(parseOpinetDiesel(null)).toBeNull();
    expect(parseOpinetDiesel({ RESULT: { OIL: [] } })).toBeNull();
    expect(parseOpinetDiesel({ error: "invalid key" })).toBeNull();
  });
});

describe("노선 연료비", () => {
  it("거리 ÷ 연비 × 경유가, 10원 단위", () => {
    const r = tripFuel(45_000, 4.5, 1600); // 45km → 10L
    expect(r.liters).toBeCloseTo(10);
    expect(r.won).toBe(16_000);
  });
  it("연비·거리·가격이 0이면 0", () => {
    expect(tripFuel(10_000, 0, 1600).won).toBe(0);
    expect(tripFuel(0, 4.5, 1600).won).toBe(0);
    expect(tripFuel(10_000, 4.5, 0).won).toBe(0);
  });
});
