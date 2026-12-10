import { describe, expect, it } from "vitest";
import { renumberLines } from "../estimate";

describe("renumberLines: 견적조건 번호를 이어 매긴다", () => {
  it("내용 없는 번호 줄('1)')과 빈 줄은 뺀다", () => {
    expect(renumberLines(["1) 결제방식 : 계좌이체", "2) 납품일은 협의 가능", "", "1)"])).toEqual(["1) 결제방식 : 계좌이체", "2) 납품일은 협의 가능"]);
  });
  it("양식 문구는 앞 번호 다음부터", () => {
    expect(renumberLines(["1) 지게차 지원 불가", "※ 우천 시 지연"], 2)).toEqual(["3) 지게차 지원 불가", "※ 우천 시 지연"]);
  });
  it("'1.' 번호도 같은 꼴로, '1.5톤' 같은 숫자는 번호가 아니다", () => {
    expect(renumberLines(["1. 배송 포함", "1.5톤 차량 진입"])).toEqual(["1) 배송 포함", "1.5톤 차량 진입"]);
  });
});
