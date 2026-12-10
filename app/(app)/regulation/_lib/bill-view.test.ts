// 변경 내역 "국회 본회의 가결" 줄의 "법률안 진행" 칸 나누기(95단계). 가짜 의안명·제안자.
import { describe, expect, it } from "vitest";
import { billProgressParts } from "./bill-view";

describe("법률안 진행 칸", () => {
  it("의안명 | 제안자 | 단계를 나누고, 직전 단계가 있으면 '→'로", () => {
    expect(billProgressParts("시험법 일부개정법률안(대안)(시험위원장) | 시험위원장 | 본회의 원안가결 2026-10-01", "법사위 처리(수정가결) 2026-09-25")).toEqual({
      billName: "시험법 일부개정법률안(대안)(시험위원장)",
      proposer: "시험위원장",
      progress: "법사위 처리(수정가결) 2026-09-25 → 본회의 원안가결 2026-10-01",
    });
  });
  it("직전 단계를 모르면(올해 이력·처음 본 가결 안) 지금 단계만", () => {
    expect(billProgressParts("시험법 일부개정법률안 | 홍길동의원 등 10인 | 본회의 수정가결 2026-03-05", null).progress).toBe("본회의 수정가결 2026-03-05");
  });
  it("모양이 다르면 의안명·제안자는 비우고 진행은 저장값 그대로", () => {
    expect(billProgressParts("본회의 원안가결 2026-10-01", null)).toEqual({ billName: "", proposer: "", progress: "본회의 원안가결 2026-10-01" });
  });
});
