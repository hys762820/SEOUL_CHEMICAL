import { describe, expect, it } from "vitest";
import { opsAlerts, statusFromHttp, type HealthSnapshot } from "../billing";

const snap = (results: HealthSnapshot["results"]): HealthSnapshot => ({ at: "2026-12-01T00:00:00Z", results });

describe("결제·충전 경고", () => {
  it("HTTP 상태를 나눈다", () => {
    expect(statusFromHttp(200)).toBe("ok");
    expect(statusFromHttp(402)).toBe("charge");
    expect(statusFromHttp(429)).toBe("pay");
    expect(statusFromHttp(401)).toBe("auth");
    expect(statusFromHttp(500)).toBe("error");
  });

  it("한도 초과는 빨강, 맨 앞", () => {
    const a = opsAlerts({ today: "2026-12-01", health: snap([{ id: "kakao-local", status: "pay", detail: "429" }]), settings: {} });
    expect(a[0]).toMatchObject({ level: "red", title: "카카오 주소·키워드 검색 결제·사용 한도 확인 필요" });
  });

  it("비즈월렛 충전 잔액: 0원이면 충전 필요, 기준 미만이면 충전 권장", () => {
    const zero = opsAlerts({ today: "2026-12-01", health: null, settings: { "kakao-local": { balance: 0 } } });
    expect(zero[0]).toMatchObject({ level: "red", title: "카카오 주소·키워드 검색 충전 필요", action: { label: "충전하러 가기" } });
    const low = opsAlerts({ today: "2026-12-01", health: null, settings: { "kakao-map": { balance: 5000, lowBalance: 10000 } } });
    expect(low.map((x) => x.title)).toEqual(["카카오 지도 충전 권장"]);
    const fine = opsAlerts({ today: "2026-12-01", health: null, settings: { "kakao-map": { balance: 50000, lowBalance: 10000 } } });
    expect(fine).toEqual([]);
  });

  it("도입 예정 서비스는 키가 없어도 경고하지 않는다", () => {
    const a = opsAlerts({ today: "2026-12-01", health: snap([{ id: "vercel", status: "no-key", detail: "" }, { id: "kakao-local", status: "no-key", detail: "" }]), settings: {} });
    expect(a.map((x) => x.title)).toEqual(["카카오 주소·키워드 검색 키 없음"]);
  });
});
