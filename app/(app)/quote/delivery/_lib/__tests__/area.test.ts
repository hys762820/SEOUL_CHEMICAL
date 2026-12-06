import { describe, expect, it } from "vitest";
import { areaLabel, areaOfAddress } from "../address";

describe("주소에서 동네 이름", () => {
  it("구가 있으면 구", () => {
    expect(areaOfAddress("경기 성남시 분당구 가상로 1")).toBe("분당");
    expect(areaOfAddress("서울특별시 강남구 가상로 2")).toBe("강남");
  });
  it("구가 없으면 시·군", () => {
    expect(areaOfAddress("경기도 광주시 오포읍 가상로 3")).toBe("광주");
    expect(areaOfAddress("경기 양평군 가상면 4")).toBe("양평");
  });
  it("세종처럼 시·도만 있으면 그 이름", () => {
    expect(areaOfAddress("세종특별자치시 가상로 5")).toBe("세종");
  });
});

describe("여러 곳의 동네 이름", () => {
  it("많이 가는 순 2곳까지, 나머지는 외 n", () => {
    expect(areaLabel(["경기 광주시 가상로 1", "경기 성남시 분당구 가상로 2", "경기 성남시 분당구 가상로 3", "서울 강남구 가상로 4"])).toBe("분당·광주 외 1");
  });
  it("못 뽑으면 빈 글자", () => {
    expect(areaLabel([""])).toBe("");
  });
});

describe("한 글자 동네", () => {
  it("구·시를 떼면 한 글자면 그대로", () => {
    expect(areaOfAddress("인천광역시 서구 가상로 1")).toBe("서구");
    expect(areaOfAddress("경기도 오산시 가상로 2")).toBe("오산");
  });
});
