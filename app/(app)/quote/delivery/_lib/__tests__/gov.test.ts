import { describe, expect, it } from "vitest";
import { planVehicles, soloOf, soloOfTrip } from "../dispatch";
import { assignTrips } from "../fleet";
import { setSavedGov, withGov } from "../gov";
import { DEPOT } from "../regions";
import type { PlannedVehicle, Stop } from "../types";

// 가명 · 가짜 좌표 · 가짜 견적번호만 쓴다.
function stop(id: string, kg: number, lat: number, lng: number, gov = false): Stop {
  return {
    id, apartment: `A-${id}`, address: `가짜로 ${id}`, regionText: "", orders: [{ quoteNo: `Q-${id}` } as Stop["orders"][number]], weightKg: kg,
    unloadMethod: "수작업", unloadPlace: "지상", notes: [], unloadMin: 30,
    coord: { lat, lng }, regionId: "seoul-sw", regionFixed: false, weightFixed: false, geocoded: true, issues: [],
    sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
    sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
    ...(gov ? { gov: true } : {}),
  };
}
const trip = (id: string, kg: number, solo?: PlannedVehicle["solo"]): PlannedVehicle => ({ id, regionId: "r", type: "", loadKg: kg, stops: [{ stopId: id, pieceKg: kg }], ...(solo ? { solo } : {}) });
const driver = (id: string, kg: number) => ({ id, name: `기사 ${id}`, capacityKg: kg, regions: [] });
const base = { departMin: 480, durationOf: () => 120, urgentCount: () => 0 };
const rules = { tripsPerTruck: 2, reloadMin: 30 };

describe("관공서", () => {
  it("표시를 켜고 끄면 그 곳의 견적번호에 저장되고 배송지에 입혀진다", () => {
    const s = stop("a", 1000, 37.5, 126.9);
    const on = setSavedGov({}, s, true);
    expect(on).toEqual({ "Q-a": true });
    expect(withGov(s, on).gov).toBe(true);
    expect(withGov(withGov(s, on), setSavedGov(on, s, false)).gov).toBeUndefined();
  });

  it("관공서는 혼자 가는 운행이고, 5톤씩 나누지 않고 큰 차 톤수(25톤)로 한 대", () => {
    expect(soloOf(stop("a", 1000, 37.5, 126.9, true))).toBe("관공서");
    const { vehicles } = planVehicles([stop("g", 20000, 37.5, 126.9, true), stop("x", 1000, 37.5005, 126.9005)], { depot: DEPOT.coord });
    const gov = vehicles.filter((v) => v.solo === "관공서");
    expect(gov).toHaveLength(1);
    expect(gov[0]).toMatchObject({ loadKg: 20000, type: "25톤" });
    expect(gov[0].stops.map((x) => x.stopId)).toEqual(["g"]);
    // 나중에 표시한 곳: 저장된 운행에 solo 가 없어도 들어간 곳으로 안다
    expect(soloOfTrip(trip("g", 3000), { g: stop("g", 3000, 37.5, 126.9, true) })).toBe("관공서");
  });

  it("관공서 운행은 큰 차 기사만, 큰 차 기사는 관공서 운행만", () => {
    const r = assignTrips([trip("g", 3000, "관공서"), trip("x", 3000)], [driver("small", 5000), driver("big", 25000)], rules, base);
    expect(r.byTrip.g.truckId).toBe("big");
    expect(r.byTrip.x.truckId).toBe("small");
  });

  it("큰 차 기사가 없으면 관공서 운행은 못 가고 이유를 알려 준다 (추천용 새 5톤 기사도 안 만든다)", () => {
    const r = assignTrips([trip("g", 3000, "관공서")], [driver("small", 5000)], rules, { ...base, grow: { capacityKg: 5000 } });
    expect(r.byTrip.g).toBeUndefined();
    expect(r.unassigned[0]).toMatchObject({ tripId: "g", noBig: true, reason: expect.stringContaining("25톤") });
  });
});
