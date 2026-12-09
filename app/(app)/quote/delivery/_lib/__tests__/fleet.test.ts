import { describe, expect, it } from "vitest";
import { assignTrips, chooseRegionPlans, tripDepartures } from "../fleet";
import type { Timeline } from "../dispatch";
import type { PlannedVehicle } from "../types";

// 가짜 노선·기사만 쓴다.
const trip = (id: string, kg: number, regionId = "r"): PlannedVehicle => ({ id, regionId, type: "", loadKg: kg, stops: [{ stopId: id, pieceKg: kg }] });
const driver = (id: string, kg: number, regions: string[] = []) => ({ id, name: `기사 ${id}`, capacityKg: kg, regions });
const base = { departMin: 480, durationOf: () => 120, urgentCount: () => 0 };
const rules = (tripsPerTruck: number, endMin?: number) => ({ tripsPerTruck, reloadMin: 30, endMin });

describe("기사·노선 배정", () => {
  it("기사 1명이 하루 노선 수까지 돈다", () => {
    const trips = ["a", "b", "c", "d"].map((x) => trip(x, 4000));
    const r = assignTrips(trips, [driver("1", 5000), driver("2", 5000)], rules(2), base);
    expect(r.unassigned).toHaveLength(0);
    expect(new Set(Object.values(r.byTrip).map((x) => x.truckId)).size).toBe(2);
    expect(Math.max(...Object.values(r.byTrip).map((x) => x.tripNo))).toBe(2);
  });

  it("그날 기사마다 정한 최대 운행: 정직원을 2번으로 줄이면 3번째 운행은 다른 기사에게", () => {
    const trips = ["a", "b", "c"].map((x) => trip(x, 4000));
    const staff = { ...driver("정", 5000), employment: "direct" as const };
    const truck = { ...driver("용", 5000), employment: "contract" as const };
    const all = assignTrips(trips, [staff, truck], rules(3), base);
    expect(Object.values(all.byTrip).every((x) => x.truckId === "정")).toBe(true);
    const two = assignTrips(trips, [staff, truck], { ...rules(3), tripsOf: { 정: 2 } }, base);
    expect(Object.values(two.byTrip).filter((x) => x.truckId === "정")).toHaveLength(2);
    expect(Object.values(two.byTrip).filter((x) => x.truckId === "용")).toHaveLength(1);
    expect(two.unassigned).toHaveLength(0);
  });

  it("실은 양이 차 톤수보다 많으면 그 기사에게 주지 않는다 (여러 곳 4.9톤은 4.7톤 차 X, 한 곳은 10%까지 봐줌)", () => {
    const two: PlannedVehicle = { id: "big", regionId: "r", type: "", loadKg: 4900, stops: [{ stopId: "a", pieceKg: 2450 }, { stopId: "b", pieceKg: 2450 }] };
    const r = assignTrips([two], [driver("1", 4700), driver("2", 4500)], rules(3), base);
    expect(r.unassigned[0]).toMatchObject({ tripId: "big", reason: expect.stringContaining("실을 차 없음") });
    // 한 곳 4.9톤: 4.7톤 차의 10%(5.17톤) 안이라 싣는다 / 5.3톤은 못 싣는다
    expect(assignTrips([trip("one", 4900)], [driver("1", 4700)], rules(3), base).byTrip.one).toBeDefined();
    expect(assignTrips([trip("one", 5300)], [driver("1", 4700)], rules(3), base).unassigned).toHaveLength(1);
    // 톤수 안인 기사가 있으면 그 기사 먼저
    expect(assignTrips([trip("one", 4900)], [driver("1", 4700), driver("2", 5000)], rules(3), base).byTrip.one.truckId).toBe("2");
    const ok = assignTrips([trip("mid", 4650)], [driver("1", 4700)], rules(3), base);
    expect(ok.byTrip.mid.capacityKg).toBe(4700);
  });

  it("기사가 모자라면 긴급 노선부터 보낸다", () => {
    const trips = [trip("보통", 4000), trip("긴급", 4000)];
    const r = assignTrips(trips, [driver("1", 5000)], rules(1), { ...base, urgentCount: (t: PlannedVehicle) => (t.id === "긴급" ? 1 : 0) });
    expect(Object.keys(r.byTrip)).toEqual(["긴급"]);
    expect(r.unassigned.map((u) => u.tripId)).toEqual(["보통"]);
  });

  describe("정직원 먼저, 약속 먼저", () => {
    // '정' 은 앞 운행이 10:00에 끝나 10:30에 출발, '용' 은 08:00에 바로 출발할 수 있다
    const opts = { ...base, taken: { 정: { trips: 1, endMin: 600 } } };
    const staff = { ...driver("정", 5000), employment: "direct" as const };
    const truck = { ...driver("용", 5000), employment: "contract" as const };

    it("둘 다 약속·마감을 지키면 용달이 더 일찍 끝나도 정직원에게 준다", () => {
      const r = assignTrips([trip("a", 4000)], [truck, staff], rules(2, 18 * 60), opts);
      expect(r.byTrip.a.name).toBe("기사 정");
    });

    it("정직원에게 주면 약속에 늦고 용달은 안 늦으면 용달에게 준다", () => {
      // 10:00 넘어 출발하면 40분 늦는 곳
      const windowCost = (_t: PlannedVehicle, start: number) => ({ late: start > 600 ? 40 : 0, wait: 0 });
      const r = assignTrips([trip("a", 4000)], [truck, staff], rules(2, 18 * 60), { ...opts, windowCost });
      expect(r.byTrip.a.name).toBe("기사 용");
      expect(r.late).toEqual([]);
    });

    it("누구에게 줘도 늦으면 덜 늦는 기사에게 주고 '늦음'으로 알린다", () => {
      const windowCost = (_t: PlannedVehicle, start: number) => ({ late: start > 600 ? 60 : 10, wait: 0 });
      const r = assignTrips([trip("a", 4000)], [truck, staff], rules(2, 18 * 60), { ...opts, windowCost });
      expect(r.byTrip.a.name).toBe("기사 용");
      expect(r.late).toEqual(["a"]);
    });
  });

  it("마감 시각 안에 못 돌아오면 2노선을 주지 않는다", () => {
    const trips = ["a", "b"].map((x) => trip(x, 4000));
    const r = assignTrips(trips, [driver("1", 5000)], rules(3, 18 * 60), { ...base, durationOf: () => 300 });
    expect(Object.keys(r.byTrip)).toHaveLength(1);
    expect(r.unassigned[0].reason).toContain("마감");
  });

  describe("마지막 운행 뒤에는 모두 퇴근 (창고 복귀 없음)", () => {
    // 앞 운행이 13:00에 창고 도착 → 상차 30분 → 13:30 출발.
    // 이 운행은 마지막 하차가 17:50에 끝나고 창고 도착은 18:20. 마감 18:00
    const opts = {
      ...base,
      taken: { "1": { trips: 1, endMin: 13 * 60 } },
      durationOf: () => 290,
      timelineOf: (_t: PlannedVehicle, start: number) =>
        ({ arrive: [start + 230], wait: [0], late: [0], leave: [start + 260], back: start + 290, totalDistanceM: 0, returnLeg: { distanceM: 0, durationMin: 30 }, rest: null }) as Timeline,
    };

    it("기사님도 마지막 하차(17:50)가 마감 안이면 이 운행을 받는다 (창고 도착 18:20은 안 봄)", () => {
      const r = assignTrips([trip("a", 4000)], [{ ...driver("1", 5000), employment: "direct" as const }], rules(3, 18 * 60), opts);
      expect(r.byTrip.a).toMatchObject({ truckId: "1", tripNo: 2 });
    });

    it("용달은 마지막 하차(17:50)가 마감 안이면 이 운행을 받는다", () => {
      const r = assignTrips([trip("a", 4000)], [{ ...driver("1", 5000), employment: "contract" as const }], rules(3, 18 * 60), opts);
      expect(r.byTrip.a).toMatchObject({ truckId: "1", tripNo: 2 });
    });
  });

  it("추천 계산: 기사를 필요한 만큼 늘려 몇 명이 필요한지 센다", () => {
    const trips = ["a", "b", "c", "d", "e"].map((x) => trip(x, 4800));
    const r = assignTrips(trips, [], rules(2, 18 * 60), { ...base, grow: { capacityKg: 5000 } });
    expect(r.unassigned).toHaveLength(0);
    expect(r.trucks.filter((k) => k.trips.length > 0)).toHaveLength(3);
  });

  it("기사 톤수에 맞춰 일부 권역을 작은 한도로 짜서 작은 차도 쓴다", () => {
    const mk = (reg: string, n: number, kg: number) => Array.from({ length: n }, (_, i) => ({ ...trip(`${reg}${kg}-${i}`, kg), regionId: reg }));
    const plans = [
      { capKg: 5000, vehicles: [...mk("A", 3, 4900), ...mk("B", 3, 4900)] },
      { capKg: 4500, vehicles: [...mk("A", 4, 4400), ...mk("B", 4, 4400)] },
    ];
    const ds = [driver("1", 5000), driver("2", 4500), driver("3", 4500)];
    const { vehicles, capOf } = chooseRegionPlans(plans, ds, 3);
    expect(Object.values(capOf)).toContain(4500);
    const asg = assignTrips(vehicles, ds, rules(3), base);
    const sent = vehicles.filter((v) => asg.byTrip[v.id]).reduce((s, v) => s + v.loadKg, 0);
    expect(sent).toBeGreaterThan(3 * 4900);
  });

  it("2노선은 1노선이 돌아오고 다시 싣는 시간 뒤에 출발한다", () => {
    const d = tripDepartures(
      [{ id: "x1", truckId: "T", tripNo: 1 }, { id: "x2", truckId: "T", tripNo: 2 }],
      480, 30, (_id, dep) => dep + 150,
    );
    expect(d).toEqual({ x1: 480, x2: 480 + 150 + 30 });
  });
});
