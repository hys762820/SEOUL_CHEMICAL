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

  it("제목은 'n번째 운행', 다음 운행이 있으면 창고 복귀 · 마지막이면 배송 끝 · 퇴근", () => {
    const byId = { a: stop("a", "경기 시흥시 가상로 1"), b: stop("b", "경기 시흥시 가상로 2") };
    const one = { ...trip(["a"]), id: "기사A · 1노선", truckId: "t1", tripNo: 1, driverName: "기사A" } as RoutedVehicle;
    const two = { ...trip(["b"]), id: "기사A · 2노선", truckId: "t1", tripNo: 2, driverName: "기사A" } as RoutedVehicle;
    const html = releaseOrderHtml({ deliveryDate: "2026-12-09", weekday: "수", departOf: {}, vehicles: [one, two], stopById: byId });
    expect(html).toContain("<small>기사A · 1번째 운행</small>");
    expect(html).not.toContain("노선</small>");
    const [p1, p2] = html.split("<section>").slice(1);
    expect(p1).toContain("<th>창고 복귀</th>");
    expect(p2).toContain("<th>배송 끝</th>");
    expect(p2).toContain(" · 퇴근");
    expect(html).not.toContain("복귀 예정");
  });
});
