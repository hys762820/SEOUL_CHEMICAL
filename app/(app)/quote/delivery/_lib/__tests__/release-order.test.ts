import { describe, expect, it } from "vitest";
import { releaseOrderHtml } from "../release-order";
import type { RoutedVehicle, Stop } from "../types";

// 가명·가짜 주소만 쓴다.
const stop = (id: string, address: string, unloadPlace = "지상"): Stop =>
  ({ id, apartment: `A-${id}`, address, regionText: "", orders: [], weightKg: 1000, unloadMethod: "수작업", unloadPlace, notes: [], unloadMin: 30, timeWindow: null, coord: { lat: 37.4, lng: 126.8 }, regionId: "siheung" }) as unknown as Stop;
const trip = (ids: string[]): RoutedVehicle =>
  ({ id: "1호차", regionId: "siheung", type: "4.5톤", loadKg: 2000, stops: ids.map((stopId) => ({ stopId, pieceKg: 1000 })), legs: ids.concat("x").map(() => ({ distanceM: 1000, durationMin: 10 })), path: [], source: "estimate" }) as RoutedVehicle;

describe("출고 지시서", () => {
  it("권역 대신 실제로 가는 지역을 다 적는다", () => {
    const byId = { a: stop("a", "경기 시흥시 가상로 1"), b: stop("b", "인천 남동구 가상로 2") };
    const html = releaseOrderHtml({ deliveryDate: "2026-12-09", weekday: "수", departOf: {}, vehicles: [trip(["a", "b"])], stopById: byId });
    expect(html).toContain("<th>지역</th><td>시흥·남동");
    expect(html).not.toContain("<th>권역</th>");
  });

  it("지하인 곳은 지역 옆에 (지하 · 독차)", () => {
    const html = releaseOrderHtml({ deliveryDate: "2026-12-09", weekday: "수", departOf: {}, vehicles: [trip(["u"])], stopById: { u: stop("u", "경기 시흥시 가상로 3", "지하") } });
    expect(html).toContain("(지하 · 독차)");
  });
});
