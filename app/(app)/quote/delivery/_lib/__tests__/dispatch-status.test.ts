import { describe, expect, it } from "vitest";
import { dispatchStatusRows, STATUS_HEADER } from "../dispatch-status";
import type { HistoryRoute } from "../driver-view";
import type { OrderLine } from "../history";

// 가명·가짜 번호만 쓴다.
const order: OrderLine = {
  quote_no: "Q-1",
  receipt_date: "2099-01-01",
  order_date: "2099-01-02",
  is_ordered: true,
  delivery_date: "2099-01-10",
  time_from_min: 13 * 60,
  time_to_min: null,
  apartment_name: "A-1 아파트",
  site_contact: null,
  mobile: "010-0000-0001",
  office_phone: null,
  sido: "경기",
  sigungu: "가상시",
  district: null,
  address_detail: "가상로 1",
  unload_method: "manual",
  floor_info: "지상 1곳",
  special_note: null,
  underground_truck_fee: 30000,
  items: [
    { line_no: 2, product_name: "제설제B", spec_kg: 20, spec_text: null, qty: 50, unit_price: 9000 },
    { line_no: 1, product_name: "제설제A", spec_kg: "20", spec_text: null, qty: 150, unit_price: 8000 },
  ],
};
const route = (stops: HistoryRoute["stops"]): HistoryRoute => ({ token: "t1", date: "2099-01-10", tripId: "기사A · 1노선", driver: "기사A", truckId: "d1", plannedStart: null, departedAt: null, finishedAt: 0, stops });
const col = (row: (string | number)[], name: (typeof STATUS_HEADER)[number]) => row[STATUS_HEADER.indexOf(name)];

describe("배차 현황 엑셀 줄", () => {
  it("견적 한 품목이 한 줄, 배송료는 그 곳 몫을 품목 무게로 다시 나눈다", () => {
    const rows = dispatchStatusRows(
      [route([{ seq: 1, apt: "A-1", quoteNo: "Q-1", promise: null, arrivedAt: null, doneAt: 1, failedAt: null, result: "done", note: null, freight: 100001 }])],
      (q) => (q === "Q-1" ? order : undefined),
      () => "00가0000",
    );
    expect(rows).toHaveLength(2);
    expect(col(rows[0], "품명")).toBe("제설제A");
    expect(col(rows[0], "KG")).toBe(3000);
    expect(col(rows[1], "KG")).toBe(1000);
    expect(col(rows[0], "배송료")).toBe(75001);
    expect(col(rows[1], "배송료")).toBe(25000);
    expect(col(rows[0], "상세주소")).toBe("경기 가상시 가상로 1");
    expect(col(rows[0], "차량정보")).toBe("00가0000");
    expect(col(rows[0], "기사님")).toBe("기사A 기사님");
    expect(col(rows[0], "비고")).toBe("지상 1곳");
    expect(col(rows[0], "납품희망(이후)*오후")).toBe("13:00");
    expect(col(rows[0], "단가")).toBe(8000);
    expect(col(rows[1], "단가")).toBe(9000);
    expect(col(rows[0], "지하·독차 비용")).toBe(30000);
    expect(col(rows[1], "지하·독차 비용")).toBe("");
    expect(col(rows[0], "배송 결과")).toBe("");
  });

  it("견적을 못 찾으면 기록의 아파트·품목 글로 한 줄, 못 내림은 결과 칸에", () => {
    const rows = dispatchStatusRows(
      [route([{ seq: 1, apt: "A-2", quoteNo: "Q-9", promise: null, arrivedAt: null, doneAt: null, failedAt: 1, result: "failed", note: null, items: "제설제 25kg×40포" }])],
      () => undefined,
      () => undefined,
    );
    expect(rows).toHaveLength(1);
    expect(col(rows[0], "아파트명")).toBe("A-2");
    expect(col(rows[0], "KG")).toBe(1000);
    expect(col(rows[0], "배송료")).toBe("");
    expect(col(rows[0], "배송 결과")).toBe("못 내림");
    expect(col(rows[0], "작업시간(분)")).toBe("");
  });

  it("작업시간(분) = 도착 → 완료, 그 곳 첫 품목 줄에만", () => {
    const rows = dispatchStatusRows(
      [route([{ seq: 1, apt: "A-1", quoteNo: "Q-1", promise: null, arrivedAt: 0, doneAt: 60 * 60000, failedAt: null, result: "done", note: null }])],
      (q) => (q === "Q-1" ? order : undefined),
      () => undefined,
    );
    expect(col(rows[0], "작업시간(분)")).toBe(60);
    expect(col(rows[1], "작업시간(분)")).toBe("");
  });
});
