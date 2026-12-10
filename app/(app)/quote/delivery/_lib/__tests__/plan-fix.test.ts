import { describe, expect, it } from "vitest";
import type { Driver } from "../fleet";
import { buildPlan } from "../plan";
import type { Stop } from "../types";

// 시흥 권역 가짜 배송지 (가명)
const stop = (id: string, kg: number): Stop =>
  ({ id, apartment: id, address: "", regionText: "", orders: [], weightKg: kg, unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30, sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null, sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "", coord: { lat: 37.35, lng: 126.79 }, regionId: "siheung" }) as unknown as Stop;

const drv = (id: string, kg: number, active: boolean, employment: Driver["employment"] = "direct"): Driver => ({ id, name: id, capacityKg: kg, regions: [], active, employment });

describe("buildPlan fix (오늘 고른 기사로 모자랄 때: 2번 돌기 → 용달)", () => {
  const base = { rules: { tripsPerTruck: 1, reloadMin: 30, endMin: 18 * 60 }, maxStops: 1, departMin: 480, isUrgent: () => false };

  it("고르지 않은 기사는 켜라고 하지 않고, 고른 기사님이 2번 돌면 된다고 알려 준다", () => {
    // 4.5톤 을은 5톤 짐을 못 싣고, 병은 오늘 안 나옴 → 갑 2번
    const plan = buildPlan({ ...base, stops: [stop("A-1", 5000), stop("A-2", 5000)], drivers: [drv("갑", 5000, true), drv("을", 4500, true), drv("병", 5000, false)] });
    expect(plan.preview.unassigned.length).toBe(1);
    expect(plan.fix).toMatchObject({ short: 0, late: 0, stillLate: 0 });
    expect(plan.fix?.twice.map((d) => d.id)).toEqual(["갑"]);
  });

  it("2번으로도 모자라면 용달 몇 명 (안 부른 용달은 켜라고 하지 않음)", () => {
    const three = ["A-1", "A-2", "A-3"].map((x) => stop(x, 5000));
    const plan = buildPlan({ ...base, stops: three, drivers: [drv("갑", 5000, true), drv("정", 5000, false, "contract")] });
    expect(plan.fix?.twice.map((d) => d.id)).toEqual(["갑"]);
    expect(plan.fix?.short).toBe(1);
  });

  it("용달은 2번으로 늘리라고 하지 않는다", () => {
    const plan = buildPlan({ ...base, stops: [stop("A-1", 5000), stop("A-2", 5000)], drivers: [drv("정", 5000, true, "contract")] });
    expect(plan.fix?.twice).toEqual([]);
    expect(plan.fix?.short).toBe(1);
  });

  it("다 가면 fix 는 없다", () => {
    const plan = buildPlan({ ...base, stops: [stop("A-1", 1000)], drivers: [drv("갑", 5000, true)] });
    expect(plan.fix).toBeNull();
  });
});

describe("buildPlan fewer (적은 기사로도 되는지)", () => {
  const stops = ["A-1", "A-2", "A-3", "A-4", "A-5"].map((x) => stop(x, 1000));
  const three = [drv("갑", 5000, true), drv("을", 5000, true), drv("병", 5000, true)];
  const base = { maxStops: 1, departMin: 480, isUrgent: () => false };

  it("하루 3번이면 운행 5개를 2명으로도 돈다 → 2명", () => {
    const plan = buildPlan({ ...base, rules: { tripsPerTruck: 3, reloadMin: 30, endMin: 18 * 60 }, stops, drivers: three });
    expect(plan.fewer).toBe(2);
  });

  it("기사마다 오늘 최대 2번으로 줄였으면 2명으로는 4개뿐이라 버튼이 안 나온다", () => {
    const tripsOf = { 갑: 2, 을: 2, 병: 2 };
    const plan = buildPlan({ ...base, rules: { tripsPerTruck: 3, tripsOf, reloadMin: 30, endMin: 18 * 60 }, stops, drivers: three });
    expect(plan.recommend.drivers).toBe(2);
    expect(plan.fewer).toBeNull();
  });
});

describe("buildPlan 확정 회전 (잠금)", () => {
  const base = { rules: { tripsPerTruck: 2, reloadMin: 30, endMin: 18 * 60 }, maxStops: 1, departMin: 480, isUrgent: () => false };
  it("확정 회전은 그대로 두고, 그 기사는 확정 회전 뒤에 새 회전을 받는다", () => {
    const a = stop("A-1", 1000);
    const b = stop("A-2", 1000);
    const lockedTrip = { id: "lock:갑:1", regionId: "siheung", type: "5톤", truckId: "갑", tripNo: 1, driverName: "갑", capacityKg: 5000, loadKg: 1000, stops: [{ stopId: a.id, pieceKg: 1000 }] };
    const plan = buildPlan({ ...base, stops: [b], allStops: [a, b], drivers: [drv("갑", 5000, true)], locked: { trips: [lockedTrip], pinOf: () => 540 } });
    expect(plan.locked["갑"].trips.map((v) => v.id)).toEqual(["lock:갑:1"]);
    expect(plan.locked["갑"].sched["lock:갑:1"].start).toBe(540);
    const start = plan.tripStarts.find((x) => x.v.id === plan.trips[0].id)!.start;
    expect(start).toBeGreaterThanOrEqual(plan.locked["갑"].back + 30);
  });
});
