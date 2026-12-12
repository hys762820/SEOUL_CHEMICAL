import { describe, expect, it } from "vitest";
import { releaseOrderHtml } from "../release-order";
import type { OrderRow, RoutedVehicle, Stop } from "../types";

// 가명·가짜 주소·가짜 번호만 쓴다.
const line = (quoteNo: string, item: string, unitKg: number, bags: number) => ({ quoteNo, item, unitRaw: String(unitKg), unitKg, bags }) as OrderRow;
const stop = (id: string, orders: OrderRow[], unloadPlace = "지상"): Stop =>
  ({ id, apartment: `A-${id}`, address: `경기 가상시 가상로 ${id}`, regionText: "", orders, weightKg: 1000, unloadMethod: "수작업", unloadPlace, notes: [], unloadMin: 30, timeWindow: null, contactMobile: "010-0000-0000", contactOffice: "", coord: { lat: 37.4, lng: 126.8 }, regionId: "siheung" }) as unknown as Stop;
const trip = (ids: string[], pieceKg = 1000): RoutedVehicle =>
  ({ id: "1호차", regionId: "siheung", type: "4.5톤", loadKg: 2000, truckId: "t1", tripNo: 1, driverName: "기사A", stops: ids.map((stopId) => ({ stopId, pieceKg })), legs: [], path: [], source: "estimate" }) as unknown as RoutedVehicle;
const sections = (html: string) => html.split("<section>").slice(1);

describe("출고지시서 (거래명세표 양식)", () => {
  it("견적 한 건이 한 장, 같은 명세표 3장 + 차량번호", () => {
    const byId = { a: stop("a", [line("Q-1", "제설제", 20, 15)]), b: stop("b", [line("Q-2", "제설제", 25, 40)]) };
    const html = releaseOrderHtml({ deliveryDate: "2099-01-10", weekday: "수", vehicles: [trip(["a", "b"])], stopById: byId, vehicleNoOf: () => "00가0000" });
    const [p1, p2] = sections(html);
    expect(sections(html)).toHaveLength(2);
    expect(p1.match(/공급처/g)).toHaveLength(3);
    expect(p1).toContain("Q-1");
    expect(p1).toContain("2099. 01. 10");
    expect(p1).toContain("<b>A-a</b>");
    expect(p1).toContain("010-0000-0000");
    expect(p1).toContain(`<td class="c">300kg</td>`);
    expect(p1).toContain("00가0000");
    expect(p2).toContain("Q-2");
    expect(p2).toContain("기사A · 1번째 운행 · 2번째 곳");
  });

  it("한 곳에 견적이 둘이면 두 장", () => {
    const html = releaseOrderHtml({ deliveryDate: "2099-01-10", weekday: "수", vehicles: [trip(["a"])], stopById: { a: stop("a", [line("Q-1", "제설제", 20, 10), line("Q-3", "염화칼슘", 25, 4)]) } });
    expect(sections(html)).toHaveLength(2);
  });

  it("지하는 비고에 '지하 · 독차', 나눠 실으면 이 차 양", () => {
    const html = releaseOrderHtml({ deliveryDate: "2099-01-10", weekday: "수", vehicles: [trip(["u"], 400)], stopById: { u: stop("u", [line("Q-4", "제설제", 20, 50)], "지하") } });
    expect(html).toContain("이 차에 400kg만 (전체 1,000kg)");
    expect(html).toContain("지하 · 독차");
  });
});
