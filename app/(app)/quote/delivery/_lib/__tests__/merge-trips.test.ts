import { describe, expect, it } from "vitest";
import { joinTrips, mergeSameDriver, spanCheck } from "../plan";
import type { Assignment } from "../fleet";
import type { PlannedVehicle } from "../types";

const trip = (id: string, kg: number, stops: string[], solo?: "독차"): PlannedVehicle => ({ id, regionId: "", type: "5톤", loadKg: kg, stops: stops.map((s) => ({ stopId: s, pieceKg: kg / stops.length })), ...(solo ? { solo } : {}) });
/** 가짜 배정: 기사 k(5톤) 한 명이 'u'로 시작하지 않는 운행을 다 받는다. 'u'로 시작하는 운행은 못 감 */
const assign = (list: PlannedVehicle[]) =>
  ({
    trucks: [{ id: "k", name: "A-1", capacityKg: 5000, trips: list.filter((v) => !v.id.startsWith("u")).map((v) => v.id) }],
    byTrip: {},
    unassigned: list.filter((v) => v.id.startsWith("u")).map((v) => ({ tripId: v.id, reason: "기사 부족" })),
    late: [],
  }) as unknown as Assignment;
const len = () => 0;

describe("같은 기사 운행 합치기", () => {
  it("한 차에 다 실리면 두 운행을 하나로 (처음에 다 싣고 안 돌아옴)", () => {
    const list = [trip("t1", 3500, ["s1", "s2"]), trip("t2", 1000, ["s3"])];
    const r = mergeSameDriver(list, assign(list), assign, len);
    expect(r.trips).toHaveLength(1);
    expect(r.trips[0].stops.map((s) => s.stopId)).toEqual(["s1", "s2", "s3"]);
    expect(r.trips[0].loadKg).toBe(4500);
  });

  it("합치면 근교 거리(15km)를 넘으면 그대로 (회의: 한 운행 안 아파트끼리 15km 안)", () => {
    // 가짜 좌표: s1 과 s2 는 약 30km, s1 과 s3 는 약 5km
    const at: Record<string, { lat: number; lng: number }> = { s1: { lat: 37.4, lng: 127.0 }, s2: { lat: 37.4, lng: 126.66 }, s3: { lat: 37.4, lng: 127.056 } };
    const within = spanCheck(15, (id) => at[id]);
    const far = [trip("t1", 2000, ["s1"]), trip("t2", 1000, ["s2"])];
    expect(mergeSameDriver(far, assign(far), assign, len, undefined, within).trips).toHaveLength(2);
    const near = [trip("t1", 2000, ["s1"]), trip("t2", 1000, ["s3"])];
    expect(mergeSameDriver(near, assign(near), assign, len, undefined, within).trips).toHaveLength(1);
  });

  it("합치면 차 톤수를 넘으면 그대로", () => {
    const list = [trip("t1", 3500, ["s1"]), trip("t2", 2000, ["s2"])];
    expect(mergeSameDriver(list, assign(list), assign, len).trips).toHaveLength(2);
  });

  it("혼자 가는 운행(독차)은 안 합침", () => {
    const list = [trip("t1", 1000, ["s1"]), trip("t2", 1000, ["s2"], "독차")];
    expect(mergeSameDriver(list, assign(list), assign, len).trips).toHaveLength(2);
  });

  it("못 가는 운행도 기사 운행에 합쳐 다 실리면 합침 (2번 돌지 않아도 됨)", () => {
    const list = [trip("t1", 3500, ["s1"]), trip("u1", 1000, ["s2"])];
    const r = mergeSameDriver(list, assign(list), assign, len);
    expect(r.trips.map((v) => v.id)).toEqual(["t1"]);
    expect(r.asg.unassigned).toHaveLength(0);
  });

  it("같은 곳의 나뉜 조각은 한 줄로 합치고, 짧은 순서를 고른다", () => {
    const a = trip("t1", 2000, ["s1"]);
    const b = trip("t2", 1000, ["s2", "s1"]);
    const j = joinTrips(a, b, 5000, (ids) => (ids[0] === "s2" ? 1 : 2));
    expect(j.stops).toEqual([
      { stopId: "s2", pieceKg: 500 },
      { stopId: "s1", pieceKg: 2500 },
    ]);
  });
});
