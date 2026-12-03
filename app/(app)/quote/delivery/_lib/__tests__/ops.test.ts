import { describe, expect, it } from "vitest";
import { EMPTY_MAINTAINER, opsAlerts, statusFromHttp, type HealthSnapshot } from "../billing";
import { EMPTY_SIDE, MIN_DAYS, summarize, upsertDay, type ParallelDay } from "../parallel";

const M = { ...EMPTY_MAINTAINER, name: "담당 A", phone: "010-0000-0000" };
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
    const a = opsAlerts({ today: "2026-12-01", health: snap([{ id: "kakao-local", status: "pay", detail: "429" }]), settings: {}, maintainer: EMPTY_MAINTAINER });
    expect(a[0]).toMatchObject({ level: "red", title: "카카오 주소·키워드 검색 결제·사용 한도 확인 필요" });
    expect(a.some((x) => x.title === "유지보수 담당 미지정")).toBe(true);
  });

  it("비즈월렛 충전 잔액: 0원이면 충전 필요, 기준 미만이면 충전 권장", () => {
    const zero = opsAlerts({ today: "2026-12-01", health: null, settings: { "kakao-local": { balance: 0 } }, maintainer: M });
    expect(zero[0]).toMatchObject({ level: "red", title: "카카오 주소·키워드 검색 충전 필요", action: { label: "충전하러 가기" } });
    const low = opsAlerts({ today: "2026-12-01", health: null, settings: { "kakao-map": { balance: 5000, lowBalance: 10000 } }, maintainer: M });
    expect(low.map((x) => x.title)).toEqual(["카카오 지도 충전 권장"]);
    const fine = opsAlerts({ today: "2026-12-01", health: null, settings: { "kakao-map": { balance: 50000, lowBalance: 10000 } }, maintainer: M });
    expect(fine).toEqual([]);
  });

  it("결제 카드 만료: 30일 안이면 노랑, 지나면 빨강", () => {
    const soon = opsAlerts({ today: "2026-12-10", health: null, settings: { vercel: { cardExpires: "2026-12" } }, maintainer: M });
    expect(soon[0]).toMatchObject({ level: "amber", title: "Vercel Pro 결제 카드 곧 만료" });
    const past = opsAlerts({ today: "2027-01-05", health: null, settings: { vercel: { cardExpires: "2026-12" } }, maintainer: M });
    expect(past[0]).toMatchObject({ level: "red", title: "Vercel Pro 결제 카드 만료" });
  });

  it("도입 예정 서비스는 키가 없어도 경고하지 않는다", () => {
    const a = opsAlerts({ today: "2026-12-01", health: snap([{ id: "fuel", status: "no-key", detail: "" }, { id: "kakao-local", status: "no-key", detail: "" }]), settings: {}, maintainer: M });
    expect(a.map((x) => x.title)).toEqual(["카카오 주소·키워드 검색 키 없음"]);
  });

  it("유지보수 계약 만료", () => {
    const a = opsAlerts({ today: "2026-12-01", health: null, settings: {}, maintainer: { ...M, contractUntil: "2026-11-30" } });
    expect(a[0]).toMatchObject({ level: "red", title: "유지보수 계약 만료" });
  });
});

describe("루티 병행 비교", () => {
  const day = (date: string, routi: [number, number, number, number], ours: [number, number, number, number]): ParallelDay => ({
    date,
    stops: 30,
    routi: { routes: routi[0], km: routi[1], edits: routi[2], etaErrMin: routi[3] },
    ours: { routes: ours[0], km: ours[1], edits: ours[2], etaErrMin: ours[3] },
    memo: "",
  });

  it("운행일이 모자라면 전환 조건 미충족", () => {
    const s = summarize([day("2026-12-01", [10, 300, 5, 25], [9, 280, 2, 15])], true);
    expect(s.checks.find((c) => c.key === "days")!.pass).toBe(false);
    expect(s.ready).toBe(false);
  });

  it(`${MIN_DAYS}일 이상, 모두 같거나 나으면 충족`, () => {
    const days = Array.from({ length: MIN_DAYS }, (_, i) => day(`2026-12-${String(i + 1).padStart(2, "0")}`, [10, 300, 5, 25], [10, 290, 2, 15]));
    const s = summarize(days, true);
    expect(s.ready).toBe(true);
    expect(s.metrics.find((m) => m.key === "km")).toMatchObject({ routi: 300, ours: 290, n: MIN_DAYS });
  });

  it("도착 오차가 같으면 '더 작음' 조건은 실패, 담당자 없으면 실패", () => {
    const days = Array.from({ length: MIN_DAYS }, (_, i) => day(`2026-12-${String(i + 1).padStart(2, "0")}`, [10, 300, 5, 20], [10, 300, 5, 20]));
    const s = summarize(days, false);
    expect(s.checks.find((c) => c.key === "eta")!.pass).toBe(false);
    expect(s.checks.find((c) => c.key === "maintainer")!.pass).toBe(false);
  });

  it("같은 날짜는 합치고 우리 쪽만 덮어쓴다", () => {
    let d = upsertDay([], "2026-12-01", { routi: { routes: 10, km: 300 } });
    d = upsertDay(d, "2026-12-01", { stops: 28, ours: { routes: 9, km: 281.5 } });
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ stops: 28, routi: { ...EMPTY_SIDE, routes: 10, km: 300 }, ours: { ...EMPTY_SIDE, routes: 9, km: 281.5 } });
  });
});
