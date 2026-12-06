import { describe, expect, it } from "vitest";
import { assignTrips, chooseRegionPlans, tripDepartures } from "../fleet";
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

  it("실은 양이 차 톤수보다 많으면 그 기사에게 주지 않는다 (4.7톤 차에 4.9톤 X)", () => {
    const r = assignTrips([trip("big", 4900)], [driver("1", 4700), driver("2", 4500)], rules(3), base);
    expect(r.unassigned[0]).toMatchObject({ tripId: "big", reason: expect.stringContaining("실을 차 없음") });
    const ok = assignTrips([trip("mid", 4650)], [driver("1", 4700)], rules(3), base);
    expect(ok.byTrip.mid.capacityKg).toBe(4700);
  });

  it("기사가 모자라면 긴급 노선부터 보낸다", () => {
    const trips = [trip("보통", 4000), trip("긴급", 4000)];
    const r = assignTrips(trips, [driver("1", 5000)], rules(1), { ...base, urgentCount: (t: PlannedVehicle) => (t.id === "긴급" ? 1 : 0) });
    expect(Object.keys(r.byTrip)).toEqual(["긴급"]);
    expect(r.unassigned.map((u) => u.tripId)).toEqual(["보통"]);
  });

  it("주 방면이 맞는 기사에게 먼저 준다", () => {
    const r = assignTrips([trip("x", 4000, "seoul-sw")], [driver("평택", 5000, ["pyeongtaek"]), driver("서울", 5000, ["seoul-sw"])], rules(3), base);
    expect(r.byTrip.x.name).toBe("기사 서울");
  });

  it("회사가 오늘만 정한 방면은 다른 기사가 더 일찍 끝나도 그 기사에게 준다", () => {
    // '지시' 기사는 확정 노선이 있어 10:00에야 비지만, 오늘만 서울로 정했으니 서울 노선은 그 기사에게
    const opts = { ...base, taken: { 지시: { trips: 1, endMin: 600 } } };
    const strong = assignTrips([trip("서울", 4000, "seoul-sw")], [driver("빈", 5000), { ...driver("지시", 5000, ["seoul-sw"]), areaToday: true }], rules(3), opts);
    expect(strong.byTrip["서울"].name).toBe("기사 지시");
    // 기사 정보 방면(우선)만으로는 1시간밖에 안 앞서서 더 일찍 비는 기사에게 간다
    const plain = assignTrips([trip("서울", 4000, "seoul-sw")], [driver("빈", 5000), driver("지시", 5000, ["seoul-sw"])], rules(3), opts);
    expect(plain.byTrip["서울"].name).toBe("기사 빈");
  });

  it("마감 시각 안에 못 돌아오면 2노선을 주지 않는다", () => {
    const trips = ["a", "b"].map((x) => trip(x, 4000));
    const r = assignTrips(trips, [driver("1", 5000)], rules(3, 18 * 60), { ...base, durationOf: () => 300 });
    expect(Object.keys(r.byTrip)).toHaveLength(1);
    expect(r.unassigned[0].reason).toContain("마감");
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
