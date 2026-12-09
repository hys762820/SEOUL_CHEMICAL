import { describe, expect, it } from "vitest";
import { splitForReceipt } from "../../_adapters/address-search/kakao";

describe("splitForReceipt: 주소를 접수 칸으로 나눈다", () => {
  it("도 · 시 · 도로명", () => {
    expect(splitForReceipt("경기 가상시 예시로 123")).toEqual({ sido: "경기", sigungu: "가상시", district: "", rest: "예시로 123" });
  });
  it("긴 도 이름은 짧게", () => {
    expect(splitForReceipt("경기도 가상시 예시로 1").sido).toBe("경기");
  });
  it("시 아래 구는 구 칸으로", () => {
    expect(splitForReceipt("경기 가상시 샘플구 연습로 22")).toEqual({ sido: "경기", sigungu: "가상시", district: "샘플구", rest: "연습로 22" });
  });
  it("광역시의 구는 시/군/구 칸", () => {
    expect(splitForReceipt("서울 가상구 예시로 5")).toEqual({ sido: "서울", sigungu: "가상구", district: "", rest: "예시로 5" });
  });
  it("세종은 시/군/구가 없다", () => {
    expect(splitForReceipt("세종특별자치시 예시로 7")).toEqual({ sido: "세종", sigungu: "", district: "", rest: "예시로 7" });
  });
  it("빈 주소", () => {
    expect(splitForReceipt("  ")).toEqual({ sido: "", sigungu: "", district: "", rest: "" });
  });
});
