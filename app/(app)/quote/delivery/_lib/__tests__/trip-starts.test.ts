import { describe, expect, it } from "vitest";
import { assignTrips } from "../fleet";
import { tripStartsOf } from "../plan";
import type { PlannedVehicle } from "../types";

const trip = (id: string): PlannedVehicle => ({ id, regionId: "r", type: "", loadKg: 1000, stops: [{ stopId: id, pieceKg: 1000 }] });

describe("tripStartsOf", () => {
  const rules = { tripsPerTruck: 2, reloadMin: 30, endMin: 18 * 60 };
  // 아침(9시 전) 출발은 막혀서 120분, 그 뒤는 90분 걸린다고 치자
  const durationOf = (_v: PlannedVehicle, start: number) => (start < 9 * 60 ? 120 : 90);

  it("2노선은 1노선 복귀 + 상차 시각에 출발한다 (그 시각의 시간으로)", () => {
    const trips = [trip("a"), trip("b")];
    const asg = assignTrips(trips, [{ id: "d1", name: "A", capacityKg: 5000, regions: [] }], rules, { departMin: 480, durationOf, urgentCount: () => 0 });
    const starts = tripStartsOf(asg, Object.fromEntries(trips.map((v) => [v.id, v])), 480, 30, durationOf);
    const [first, second] = asg.trucks[0].trips;
    expect(starts[first]).toBe(480);
    expect(starts[second]).toBe(480 + 120 + 30);
  });

  it("확정 노선이 있는 기사는 그 복귀 + 상차부터", () => {
    const trips = [trip("a")];
    const taken = { d1: { trips: 1, endMin: 700 } };
    const asg = assignTrips(trips, [{ id: "d1", name: "A", capacityKg: 5000, regions: [] }], rules, { departMin: 480, durationOf, urgentCount: () => 0, taken });
    const starts = tripStartsOf(asg, { a: trips[0] }, 480, 30, durationOf, taken);
    expect(starts.a).toBe(730);
  });
});
