import { describe, expect, it } from "vitest";
import { orderForWindows, timeline } from "../dispatch";
import { assignTrips } from "../fleet";
import { parseTimeText, setSavedWindow, windowFromNotes, windowLabel, withWindow } from "../time-window";
import type { PlannedVehicle, Stop } from "../types";

// 가짜 메모·가명만 쓴다.
const h = (x: number) => x * 60;

describe("약속 시간 읽기", () => {
  it("범위", () => {
    expect(parseTimeText("10:00~12:00")).toEqual({ from: h(10), to: h(12) });
    expect(parseTimeText("오전 10시 - 오전 11시 30분")).toEqual({ from: h(10), to: h(11.5) });
    expect(parseTimeText("13시부터 15시")).toEqual({ from: h(13), to: h(15) });
  });

  it("한 시각은 앞뒤 30분, 대충 적은 시각(쯤·경)은 앞뒤 1시간", () => {
    expect(parseTimeText("오후 2시")).toEqual({ from: h(13.5), to: h(14.5) });
    expect(parseTimeText("2시쯤 도착")).toEqual({ from: h(13), to: h(15) });
    expect(parseTimeText("10시경 하차 가능")).toEqual({ from: h(9), to: h(11) });
  });

  it("까지 / 이후 / 오전·오후", () => {
    expect(parseTimeText("늦어도 15시까지 도착")).toEqual({ from: null, to: h(15) });
    expect(parseTimeText("14시 이후")).toEqual({ from: h(14), to: null });
    expect(parseTimeText("오전 배송 요청")).toEqual({ from: null, to: h(12) });
    expect(parseTimeText("오후 하차")).toEqual({ from: h(12), to: null });
  });

  it("시각이 아닌 것은 읽지 않는다", () => {
    expect(parseTimeText("지게차 1시간 지원")).toBeNull();
    expect(parseTimeText("11/24 배송 요청")).toBeNull();
    expect(parseTimeText("12월 3일 가능")).toBeNull();
    expect(parseTimeText("")).toBeNull();
  });

  it("메모에서 날짜와 시각이 같이 있으면 시각만 읽는다", () => {
    expect(windowFromNotes(["지게차 1시간 지원", "배송요청일 11/24(화)오전10시"])).toEqual({ from: h(9.5), to: h(10.5) });
    expect(windowFromNotes(["결제 오후 3시 연락"])).toBeNull();
  });

  it("표시", () => {
    expect(windowLabel({ from: h(10), to: h(12) })).toBe("10:00~12:00");
    expect(windowLabel({ from: null, to: h(12) })).toBe("오전 (~12:00)");
    expect(windowLabel(null)).toBe("시간 무관");
  });
});

describe("약속 시간 저장", () => {
  const order = { row: 4, quoteNo: "Q-1", receivedAt: "", orderedAt: "", deliveryDate: "", timeText: "", item: "", unitRaw: "", unitKg: 20, bags: 1, apartment: "A-1", regionText: "", address: "", unloadMethod: "", unloadPlace: "", specialNote: "", remark: "", ordered: false };
  const s = { id: "a", orders: [order], sheetWindow: { from: null, to: h(12) }, sheetWindowSource: "note", timeWindow: null, windowSource: null } as unknown as Stop;

  it("직접 정한 값이 메모 값보다 먼저, 지우면 메모 값으로", () => {
    expect(withWindow(s, {})).toMatchObject({ timeWindow: { from: null, to: h(12) }, windowSource: "note" });
    const saved = setSavedWindow({}, s, { from: h(14), to: h(15) });
    expect(Object.keys(saved)).toEqual(["Q-1"]);
    expect(withWindow(s, saved)).toMatchObject({ timeWindow: { from: h(14), to: h(15) }, windowSource: "manual" });
    expect(withWindow(s, setSavedWindow(saved, s, null)).windowSource).toBe("note");
  });
});

describe("도착 예정과 약속 시간", () => {
  const legs = [30, 30, 30].map((d) => ({ distanceM: 0, durationMin: d }));

  it("일찍 오면 기다리고, 늦으면 늦은 시간을 적는다", () => {
    const t = timeline(h(8), legs, [30, 30], [{ from: h(10), to: null }, { from: null, to: h(10.5) }]);
    expect(t.wait).toEqual([90, 0]);
    expect(t.arrive).toEqual([h(10), h(11)]);
    expect(t.late).toEqual([0, 30]);
    expect(t.back).toBe(h(12));
  });

  it("시간대가 없으면 전과 같다", () => {
    const t = timeline(h(8), legs, [30, 30]);
    expect(t.arrive).toEqual([h(8.5), h(9.5)]);
    expect(t.wait).toEqual([0, 0]);
  });

  it("방문 순서를 약속에 맞춘다 (오전 마감인 곳을 먼저)", () => {
    const near = { id: "가까움", coord: { lat: 0, lng: 0 }, window: { from: h(13), to: null }, unloadMin: 30 };
    const far = { id: "멂", coord: { lat: 1, lng: 1 }, window: { from: null, to: h(10) }, unloadMin: 30 };
    const order = orderForWindows({ lat: 0, lng: 0 }, [near, far], h(8), (a, b) => (a.lat === b.lat ? 10 : 60));
    expect(order.map((x) => x.id)).toEqual(["멂", "가까움"]);
  });
});

describe("기사 배정과 약속 시간", () => {
  const trip = (id: string): PlannedVehicle => ({ id, regionId: "r", type: "", loadKg: 4000, stops: [{ stopId: id, pieceKg: 4000 }] });

  it("마감이 이른 노선을 먼저 주고, 오후에 받는 노선은 뒤 노선으로 미룬다", () => {
    const win: Record<string, { to: number; from: number }> = { 오후: { to: Infinity, from: h(13) }, 오전: { to: h(11), from: 0 }, 보통: { to: Infinity, from: 0 } };
    const r = assignTrips([trip("오후"), trip("보통"), trip("오전")], [{ id: "1", name: "기사 1", capacityKg: 5000, regions: [] }], { tripsPerTruck: 3, reloadMin: 30 }, {
      departMin: h(8),
      durationOf: () => 120,
      urgentCount: () => 0,
      windowOf: (t) => win[t.id],
    });
    expect(r.byTrip["오전"].tripNo).toBe(1);
    expect(r.byTrip["오후"].tripNo).toBe(3);
  });
});
