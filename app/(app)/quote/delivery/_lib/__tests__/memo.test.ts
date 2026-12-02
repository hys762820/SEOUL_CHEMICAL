import { describe, expect, it } from "vitest";
import { fieldMemo, memoKind, sortMemo, splitMemo } from "../memo";

// 가짜 메모만 쓴다 (업체명은 A사·B사).
describe("메모 나누기", () => {
  it("'/', '★', 띄어 쓴 쉼표로 나누고 괄호 안 쉼표와 날짜는 그대로 둔다", () => {
    expect(splitMemo("지게차 1시간 지원 , 비교견적 2부 (A사,B사)")).toEqual(["지게차 1시간 지원", "비교견적 2부 (A사,B사)"]);
    expect(splitMemo("11월3일,4일 배송요청")).toEqual(["11월3일,4일 배송요청"]);
    expect(splitMemo("배송요청일 11/24 오전10시 / 105동 앞")).toEqual(["배송요청일 11/24 오전10시", "105동 앞"]);
    expect(splitMemo("가격 맞추기 ★경사 높음 ★")).toEqual(["가격 맞추기", "경사 높음"]);
  });

  it("종류", () => {
    expect(memoKind("비교견적서 2부")).toBe("hidden");
    expect(memoKind("1톤 9만원")).toBe("hidden");
    expect(memoKind("10/30 결제 완료")).toBe("hidden");
    expect(memoKind("담당자: 관리과장")).toBe("hidden");
    expect(memoKind("12월 결제 예정 선납품")).toBe("hidden");
    expect(memoKind("지상 2곳 하차")).toBe("unload");
    expect(memoKind("아파트에서 지게차 부르심")).toBe("unload");
    expect(memoKind("지게차 무료지원")).toBe("unload");
    expect(memoKind("2단적재 불가")).toBe("unload");
    expect(memoKind("11월 셋째주 발송 요청")).toBe("delivery");
    expect(memoKind("매주수요일제외")).toBe("delivery");
    expect(memoKind("26일(목) 피해주세요.")).toBe("delivery");
    expect(memoKind("배송가능할때 전화주기로함")).toBe("delivery");
    expect(memoKind("경사 높음")).toBe("other");
  });

  it("출고지시서용: 견적·비용·결제는 빼고 배송·하차·기타만", () => {
    const notes = ["지게차 1시간 지원 , 비교견적 2부 (A사,B사)", "10월말 납품 , 도착도 단가 요청", "운임비 25만원"];
    expect(sortMemo(notes)).toEqual({
      delivery: ["10월말 납품"],
      unload: ["지게차 1시간 지원"],
      other: [],
      hidden: ["비교견적 2부 (A사,B사)", "도착도 단가 요청", "운임비 25만원"],
    });
    expect(fieldMemo(notes)).toEqual(["10월말 납품", "지게차 1시간 지원"]);
  });
});

describe("이어 쓴 조각", () => {
  it("견적 뒤에 쉼표로 이어 쓴 업체명도 숨기고, 괄호 안 '/'는 나누지 않는다", () => {
    expect(sortMemo(["비교견적서: A사, B사"]).hidden).toEqual(["비교견적서: A사", "B사"]);
    expect(sortMemo(["가격 맞추기 ★경사 높음"]).other).toEqual(["경사 높음"]);
    expect(splitMemo("지게차 섭외예정(배차 시 시간 미리 공지 / 늦어도 15시까지 도착)")).toHaveLength(1);
  });
});
