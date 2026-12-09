import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE, conditionLines, makeConditions, remarkLines, type Estimate } from "../estimate";

describe("견적조건", () => {
  it("접수의 특이사항을 견적조건에 적고, 여러 줄은 한 줄로 잇는다", () => {
    const text = makeConditions({ region: "가나시", floor: "지하", unload: "", payment: "", special: "경비실 연락\n오전 납품" });
    expect(text.split("\n")).toEqual(["1) 가나시 도착도가", "2) 하차지 : 지하", "3) 특이사항 : 경비실 연락, 오전 납품", "4) 납품일은 협의 가능"]);
  });

  it("특이사항이 비면 줄을 만들지 않는다", () => {
    expect(makeConditions({ region: "", floor: "", unload: "", payment: "", special: "  " })).toBe("1) 납품일은 협의 가능");
  });

  it("접수에서 적은 견적조건 · 비고가 먼저, 양식의 고정문구는 그 아래", () => {
    const estimate = { conditions: "1) 가나시 도착도가", remarks: "접수 비고" } as Estimate;
    const template = { ...DEFAULT_TEMPLATE, conditionNotes: "양식 조건", remarkNotes: "양식 비고" };
    expect(conditionLines(estimate, template)).toEqual(["1) 가나시 도착도가", "양식 조건"]);
    expect(remarkLines(estimate, template)).toEqual(["접수 비고", "◈ 양식 비고"]);
  });
  it("결제방식은 결제일 앞 줄에", () => {
    const text = makeConditions({ region: "", floor: "", unload: "", payment: "말일", method: "카드 결제" });
    expect(text.split("\n")).toEqual(["1) 결제방식 : 카드 결제", "2) 결제일 : 말일", "3) 납품일은 협의 가능"]);
  });
});
