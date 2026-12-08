import { describe, expect, it } from "vitest";
import { makeConditions } from "../estimate";

describe("견적조건", () => {
  it("접수의 특이사항을 견적조건에 적고, 여러 줄은 한 줄로 잇는다", () => {
    const text = makeConditions({ region: "가나시", floor: "지하", unload: "", payment: "", special: "경비실 연락\n오전 납품" });
    expect(text.split("\n")).toEqual(["1) 가나시 도착도가", "2) 하차지 : 지하", "3) 특이사항 : 경비실 연락, 오전 납품", "4) 납품일은 협의 가능"]);
  });

  it("특이사항이 비면 줄을 만들지 않는다", () => {
    expect(makeConditions({ region: "", floor: "", unload: "", payment: "", special: "  " })).toBe("1) 납품일은 협의 가능");
  });
});
