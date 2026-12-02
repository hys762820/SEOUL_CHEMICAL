import { describe, expect, it } from "vitest";
import { cleanAddress } from "../address";
import { incheonAlternatives, isOutOfServiceSido, regionFromAdmin, regionFromText } from "../regions";

describe("권역", () => {
  it("카카오 주소 결과로 찾기", () => {
    expect(regionFromAdmin("경기", "수원시 영통구")).toBe("suwon");
    expect(regionFromAdmin("서울", "강서구")).toBe("seoul-sw");
    expect(regionFromAdmin("인천", "중구")).toBe("incheon-s");
    expect(regionFromAdmin("인천", "서해구")).toBe("incheon-n");
    expect(regionFromAdmin("충북", "청주시 상당구")).toBe("far");
    expect(regionFromAdmin("경북", "구미시")).toBeNull();
  });
  it("주소 글자로 찾기", () => {
    expect(regionFromText("경기도화성시 가짜로 1")).toBe("pyeongtaek");
    expect(regionFromText("경기 동탄 가짜로 1")).toBe("pyeongtaek");
    expect(regionFromText("강남구 청담동")).toBe("seoul-se");
    expect(regionFromText("서울 강서구 가짜로 1")).toBe("seoul-sw");
    expect(regionFromText("인천 남동구 가짜로 1")).toBe("incheon-s");
    expect(regionFromText("시흥시 배곧동")).toBe("siheung");
  });
  it("권역 밖", () => {
    expect(isOutOfServiceSido("제주도 제주시")).toBe(true);
    expect(isOutOfServiceSido("경기도 시흥시")).toBe(false);
  });
  it("인천 옛/새 구 이름으로 다시 찾기", () => {
    expect(incheonAlternatives("인천 서해구 가짜로 1")).toContain("인천 서구 가짜로 1");
    expect(incheonAlternatives("인천광역시 동구 가짜로 1")).toContain("인천광역시 제물포구 가짜로 1");
    expect(incheonAlternatives("인천 남동구 가짜로 1")).toEqual([]);
  });
});

describe("주소 다듬기", () => {
  it("우편번호·괄호·번지를 뗀다", () => {
    expect(cleanAddress("경기도 수원시 팔달구 가짜로 15 (우)16452")).toBe("경기도 수원시 팔달구 가짜로 15");
    expect(cleanAddress("경기도 시흥시 가짜동 293번지")).toBe("경기도 시흥시 가짜동 293");
    expect(cleanAddress("경기 용인시 수지구 가짜로 89(가짜동)")).toBe("경기 용인시 수지구 가짜로 89");
    expect(cleanAddress("서울 성동구 가짜로2가 730-1")).toBe("서울 성동구 가짜로2가 730-1");
  });
});
