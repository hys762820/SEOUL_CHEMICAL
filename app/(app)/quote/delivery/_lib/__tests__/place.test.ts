import { describe, expect, it } from "vitest";
import { unitKgOf } from "../excel";
import { areaWords, pickPlace, placeQueries, placeQueryName } from "../place";
import { HEAVY_CHECK_KG } from "../stops";

// 가짜 업체·주소만 쓴다.
describe("규격 → kg", () => {
  it("숫자·kg 는 그대로, 톤백은 1톤, 톤 수가 붙으면 그 톤", () => {
    expect(unitKgOf("25")).toBe(25);
    expect(unitKgOf("20kg")).toBe(20);
    // 리터는 1리터 = 1kg
    expect(unitKgOf("17리터")).toBe(17);
    expect(unitKgOf("18L")).toBe(18);
    expect(unitKgOf("톤백")).toBe(1000);
    expect(unitKgOf("0.5톤백")).toBe(500);
    expect(unitKgOf("1.2톤 톤백")).toBe(1200);
    expect(unitKgOf("500kg 톤백")).toBe(500);
    expect(unitKgOf("한 박스")).toBeNull();
  });
  it("30톤 넘는 곳은 수량 확인 기준", () => {
    expect(HEAVY_CHECK_KG).toBe(30000);
  });
});

describe("업체명으로 주소 찾기", () => {
  it("괄호 메모·(주)·입주자대표회의를 빼고 찾는다", () => {
    expect(placeQueryName("A건축 (신규 인터넷)")).toBe("A건축");
    expect(placeQueryName("(주)B상사")).toBe("B상사");
    expect(placeQueryName("C아파트 입주자대표회의")).toBe("C아파트");
  });
  it("괄호 안이 장소 이름이면 그것으로도 찾고, 메모면 쓰지 않는다", () => {
    expect(placeQueries("가랩 (나대학교 다관)")).toEqual(["가랩", "나대학교 다관"]);
    expect(placeQueries("A건축 (신규 인터넷)")).toEqual(["A건축"]);
    expect(placeQueries("B상가 (기존 업체)")).toEqual(["B상가"]);
  });
  it("지역(시·군·구)이 맞는 곳만 고른다", () => {
    expect(areaWords("경기도 가상시 나구")).toEqual(["가상시", "나구"]);
    const hits = [
      { address: "서울 다구 가동 1", roadAddress: "서울 다구 가로 1" },
      { address: "경기 가상시 나구 라동 2", roadAddress: "경기 가상시 나구 마로 2" },
    ];
    expect(pickPlace(hits, "경기도 가상시 나구")).toBe(hits[1]);
    expect(pickPlace(hits, "경기도 바상시")).toBeNull();
    // 지역 정보가 없으면 결과가 하나일 때만
    expect(pickPlace(hits, "")).toBeNull();
    expect(pickPlace([hits[0]], "")).toBe(hits[0]);
  });
});
