import { describe, expect, it } from "vitest";
import { apartmentCandidate } from "../apartment-candidate";
import { rankCandidates } from "../rank-candidates";

// 가명 단지 · 가짜 번호
const row = {
  kapt_code: "S0000001",
  name: "가나1단지아파트",
  sido: "서울특별시",
  sigungu: "가나구",
  dong: "가나동",
  road_address: "서울특별시 가나구 가나로 1",
  jibun_address: "서울특별시 가나구 가나동 1 가나1단지아파트",
  tel: "0200000001",
  fax: "0200000002",
  tel_digits: "0200000001",
  fax_digits: "0200000002",
};

describe("공동주택 공공자료 후보", () => {
  it("도로명주소를 접수 칸으로 나누고 전화 · 팩스를 함께 준다", () => {
    const c = apartmentCandidate(row, "0200000001");
    expect(c).toMatchObject({ name: "가나1단지아파트", sido: "서울", sigungu: "가나구", addressDetail: "가나로 1", source: "apt", category: "관리사무소" });
    expect(c.tel).toBe("02-0000-0001");
    expect(c.fax).toBe("02-0000-0002");
  });

  it("팩스번호로 찾았으면 '관리사무소 팩스'로 표시한다", () => {
    expect(apartmentCandidate(row, "0200000002").category).toBe("관리사무소 팩스");
  });

  it("도로명주소가 없으면 법정동주소, 그것도 없으면 목록의 시도 · 시군구 · 동", () => {
    expect(apartmentCandidate({ ...row, road_address: null }, "0200000001").addressDetail).toBe("가나동 1 가나1단지아파트");
    expect(apartmentCandidate({ ...row, road_address: null, jibun_address: null }, "0200000001")).toMatchObject({ sido: "서울", sigungu: "가나구", addressDetail: "가나동" });
  });

  it("공동주택 후보는 지도 후보보다 앞", () => {
    const apt = apartmentCandidate(row, "0200000001");
    const kakao = { name: "다라상가", sido: "서울", sigungu: "가나구", addressDetail: "가나로 3", sourceUrl: "", source: "kakao" as const };
    expect(rankCandidates("0200000001", [kakao, apt])[0].source).toBe("apt");
  });
});
