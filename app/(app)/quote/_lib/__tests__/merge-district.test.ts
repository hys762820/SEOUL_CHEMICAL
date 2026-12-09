import { describe, expect, it } from "vitest";
import { mergeDistrict } from "../receipt";

describe("mergeDistrict: 구(시 아래)를 시/군/구에 합친다", () => {
  it("구가 없으면 그대로", () => {
    const f = { sigungu: "가상구", district: "" };
    expect(mergeDistrict(f)).toBe(f);
  });
  it("시 + 구 → '시 구'", () => {
    expect(mergeDistrict({ sigungu: "가상시", district: "샘플구" })).toEqual({ sigungu: "가상시 샘플구", district: "" });
  });
  it("이미 합쳐져 있으면 두 번 붙이지 않는다", () => {
    expect(mergeDistrict({ sigungu: "가상시 샘플구", district: "샘플구" })).toEqual({ sigungu: "가상시 샘플구", district: "" });
  });
  it("시/군/구가 비어 있으면 구만", () => {
    expect(mergeDistrict({ sigungu: "", district: "샘플구" })).toEqual({ sigungu: "샘플구", district: "" });
  });
});
