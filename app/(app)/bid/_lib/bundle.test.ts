import { describe, expect, it } from "vitest";
import { bundleReason, checkReason } from "./bundle";

describe("bundleReason", () => {
  it("한 물건만 산 공고는 묶음이 아니다", () => {
    expect(bundleReason("2026년 제설용 염화칼슘 구매", "염화칼슘")).toBeNull();
    expect(bundleReason("침출수처리약품 가성소다50% 구매", "가성소다")).toBeNull();
    expect(bundleReason("탈취설비 수산화나트륨 구매", "가성소다")).toBeNull();
    expect(bundleReason("제설제(소금) 구입", "비식용소금")).toBeNull();
  });

  it("다른 약품 이름이나 '외 N', 'N종'이 있으면 묶음이다", () => {
    expect(bundleReason("폐수처리약품(가성소다, 차아염소산나트륨, 메탄올) 구입", "가성소다")).toContain("차아염소산");
    expect(bundleReason("A-1 처리장 염화제일철 외 4종 구매", "가성소다")).not.toBeNull();
    expect(bundleReason("A-2 시설 공정약품 8종 구매", "가성소다")).not.toBeNull();
    expect(bundleReason("제설제 (소금외 1) 구매", "비식용소금")).not.toBeNull();
  });

  it("염화칼슘과 소금을 한 금액으로 산 공고는 묶음이다", () => {
    expect(bundleReason("제설제(염화칼슘, 소금)구매", "염화칼슘")).toContain("두 물건");
    expect(bundleReason("제설제(염화칼슘, 소금)구매", "비식용소금")).toContain("두 물건");
  });

  it("다른 물건의 공고가 이 품목으로 들어오면 뺀다", () => {
    expect(bundleReason("폭설에 따른 제설용 소금 구매", "염화칼슘")).toContain("다른 물건");
  });

  it("품목 이름 없이 '약품'만 적힌 공고는 묶음이다. 제설 약품은 예외다", () => {
    expect(bundleReason("A-3 시설 약품 구매(단가계약)", "가성소다")).not.toBeNull();
    expect(bundleReason("제설약품 구매", "염화칼슘")).toBeNull();
  });
});

describe("checkReason", () => {
  it("10톤 미만이거나 품목 중앙값의 5배를 넘으면 확인이 필요하다", () => {
    expect(checkReason(5, 200_000, 200_000)).not.toBeNull();
    expect(checkReason(100, 1_100_000, 200_000)).not.toBeNull();
    expect(checkReason(100, 210_000, 200_000)).toBeNull();
    expect(checkReason(null, 210_000, null)).toBeNull();
  });
});
