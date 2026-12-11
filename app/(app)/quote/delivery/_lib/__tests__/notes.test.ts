import { describe, expect, it } from "vitest";
import { checkNotes } from "../notes";

const R = "2026-11-10"; // 접수일

describe("배송 조건 메모", () => {
  it("요일 제외", () => {
    expect(checkNotes(["매주수요일제외"], R, "2026-11-25").status).toBe("blocked"); // 수
    expect(checkNotes(["매주수요일제외"], R, "2026-11-26").status).toBe("ok"); // 목
  });
  it("배송요청일", () => {
    expect(checkNotes(["11월18일 (배송요청일)"], R, "2026-11-18").status).toBe("ok");
    expect(checkNotes(["11월18일 (배송요청일)"], R, "2026-11-19")).toEqual({ status: "differ", reason: "요청일 2026-11-18" });
  });
  it("여러 날짜", () => {
    expect(checkNotes(["11월3일,4일 배송요청"], R, "2026-11-04").status).toBe("ok");
    expect(checkNotes(["배송희망일: 11/5(목)or 11/6 (금)"], R, "2026-11-06").status).toBe("ok");
  });
  it("기한", () => {
    expect(checkNotes(["11월 26일 전에 배송"], R, "2026-11-20").status).toBe("ok");
    expect(checkNotes(["11월 26일 전에 배송"], R, "2026-11-27").status).toBe("differ");
  });
  it("주·초순", () => {
    expect(checkNotes(["11월 셋째주 발송 요청"], R, "2026-11-17").status).toBe("ok");
    expect(checkNotes(["11월 셋째주 발송 요청"], R, "2026-11-25").status).toBe("differ");
    expect(checkNotes(["11월초 납품가능"], R, "2026-11-03").status).toBe("ok");
  });
  it("배송과 상관없는 날짜는 읽지 않는다", () => {
    expect(checkNotes(["26.09.23 입금 完"], R, "2026-11-20").status).toBe("none");
    expect(checkNotes(["11/13 계산서 발행"], R, "2026-11-20").status).toBe("none");
    expect(checkNotes(["비교견적 2부 요청"], R, "2026-11-20").status).toBe("none");
  });
});
