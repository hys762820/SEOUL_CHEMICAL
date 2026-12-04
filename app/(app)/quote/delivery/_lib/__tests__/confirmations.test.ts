import { describe, expect, it } from "vitest";
import { confirmedDateOf, withStopDate } from "../confirmations";
import type { OrderRow, Stop } from "../types";

const order = (quoteNo: string, row: number): OrderRow => ({
  row, quoteNo, receivedAt: "2026-11-10", orderedAt: "", deliveryDate: "", timeText: "", item: "가짜", unitRaw: "20", unitKg: 20, bags: 10, apartment: "A-1",
  regionText: "", address: "가짜로 1", unloadMethod: "수작업", unloadPlace: "", specialNote: "", remark: "", ordered: false,
});
const stop = (id: string, quotes: string[]): Stop => ({
  id, apartment: id, address: "", regionText: "", orders: quotes.map((q, i) => order(q, i + 4)), weightKg: 200,
  unloadMethod: "", unloadPlace: "", notes: [], unloadMin: 30, coord: null, regionId: null,
  regionFixed: false, weightFixed: false, geocoded: false, issues: [],
    sheetWindow: null, sheetWindowSource: null, timeWindow: null, windowSource: null,
    sheetContactName: "", contactName: "", contactSource: null, contactMobile: "", contactOffice: "",
});

describe("배송일 확정", () => {
  it("확정하면 그 날짜, 취소하면 없음", () => {
    const a = stop("A-1", ["Q-1", "Q-2"]);
    let c = withStopDate({}, [a], "2026-12-01");
    expect(confirmedDateOf(a, c)).toBe("2026-12-01");
    c = withStopDate(c, [a], null);
    expect(confirmedDateOf(a, c)).toBeNull();
  });
  it("견적번호로 저장해서 엑셀을 다시 올려도(새 배송지 객체) 남는다", () => {
    const c = withStopDate({}, [stop("A-1", ["Q-1"])], "2026-12-01");
    expect(confirmedDateOf(stop("다시 올림", ["Q-1"]), c)).toBe("2026-12-01");
    expect(confirmedDateOf(stop("다른 곳", ["Q-9"]), c)).toBeNull();
  });
  it("다른 날로 바꿀 수 있다", () => {
    const a = stop("A-1", ["Q-1"]);
    const c = withStopDate(withStopDate({}, [a], "2026-12-01"), [a], "2026-12-03");
    expect(confirmedDateOf(a, c)).toBe("2026-12-03");
  });
});

import { urgencyOf } from "../urgency";
describe("긴급", () => {
  it("발주일부터 10일이 지나면 긴급, 발주일이 없으면 접수 후 오래돼도 긴급 아님", () => {
    const s = stop("A-1", ["Q-1"]);
    expect(urgencyOf(s, "2026-11-19")).toMatchObject({ basis: "접수일", days: 9, urgent: false });
    expect(urgencyOf(s, "2027-01-30")).toMatchObject({ basis: "접수일", urgent: false }); // 발주일 없음
    s.orders[0].orderedAt = "2026-11-15";
    expect(urgencyOf(s, "2026-11-20")).toMatchObject({ basis: "발주일", days: 5, urgent: false });
    expect(urgencyOf(s, "2026-11-25")).toMatchObject({ basis: "발주일", days: 10, urgent: true });
  });
});
