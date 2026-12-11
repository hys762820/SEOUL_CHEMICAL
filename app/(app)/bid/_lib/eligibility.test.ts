import { describe, expect, it } from "vitest";
import { findEligibilitySection } from "./eligibility-section";

// 공고서에서 뽑은 글자를 흉내 낸 가짜 글. 기관명과 번호는 지어낸 것이다.
const page1 = [
  "A-1 제설제 구입 입찰 공고",
  "1. 입찰에 부치는 사항",
  "가. 품명: 염화칼슘",
  "2. 입찰서 제출 및 개찰",
  "가. 제출 기간: 2026. 1. 5. ~ 2026. 1. 9.",
  "3. 입찰참가자격",
  "가. 공고일 전일부터 본점 소재지가 가나도에 있는 업체",
  "나. 소기업·소상공인 확인서를 가진 업체",
  "4개월 이내 발급분만 인정합니다.",
].join("\n");
const page2 = ["- 2 -", "1) 확인서는 마감 전일까지 발급된 것", "4. 예정가격 및 낙찰자 결정", "가. 최저가"].join("\n");

describe("findEligibilitySection", () => {
  it("번호 붙은 제목에서 다음 번호 제목 앞까지 자른다", () => {
    const section = findEligibilitySection([page1, page2]);
    expect(section?.page).toBe(1);
    // 항목이 다음 쪽까지 이어진다. 다음 쪽 맨 위의 쪽 번호는 뺀다.
    expect(section?.endPage).toBe(2);
    expect(section?.text.split("\n")).toEqual([
      "3. 입찰참가자격",
      "가. 공고일 전일부터 본점 소재지가 가나도에 있는 업체",
      "나. 소기업·소상공인 확인서를 가진 업체",
      "4개월 이내 발급분만 인정합니다.",
      "1) 확인서는 마감 전일까지 발급된 것",
    ]);
  });

  it("여러 가지 제목 꼴을 찾는다", () => {
    for (const title of ["4. 견적서 제출 참가 자격", "3. 견적입찰 참가자격 : 다음 조건을 모두 충족", "5. 참가자격 :", "3 견적제출 참가자의 자격", "3. 입찰서 제출 및 참가자격", "3. 견적서 제출자격", "4 입 찰 참 가 자 격"]) {
      const n = Number(title[0]);
      const section = findEligibilitySection([`${n - 1}. 앞 항목\n${title}\n가. 조건\n${n + 1}. 다음 항목`]);
      expect(section?.text, title).toBe(`${title}\n가. 조건`);
    }
  });

  it("번호가 겹쳐 찍힌 제목('44')과 순서가 뒤집힌 제목('입찰참가자격3.')도 찾는다", () => {
    expect(findEligibilitySection(["44 입찰 참가 자격\n가. 조건\n55 입찰보증금"])?.text).toBe("44 입찰 참가 자격\n가. 조건");
    expect(findEligibilitySection(["입찰참가자격3.\n① 조건\n입찰보증금4."])?.text).toBe("입찰참가자격3.\n① 조건");
  });

  it("'입찰참가자격 등록'처럼 본문에만 나오면 찾지 않는다", () => {
    expect(findEligibilitySection(["1. 입찰에 부치는 사항\n조달청 입찰참가자격 등록 업체\n2. 기타"])).toBeNull();
  });

  it("다음 제목이 없으면 정해진 줄 수까지만 자른다", () => {
    const body = Array.from({ length: 100 }, (_, i) => `가${i}. 조건`).join("\n");
    expect(findEligibilitySection([`3. 입찰참가자격\n${body}`])?.text.split("\n")).toHaveLength(60);
  });
});
