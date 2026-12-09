import { describe, expect, it } from "vitest";
import { dayPlanTrip, type DriverView } from "../driver-view";

const stop = (seq: number, apt: string, eta: number) =>
  ({ seq, apt, eta, restAfter: null, status: "pending", arrivedAt: null, doneAt: null }) as unknown as DriverView["stops"][number];

describe("오늘 일정 (dayPlanTrip)", () => {
  it("창고에서 싣는 배송지 번호를 지금 순서의 순번으로 바꾼다", () => {
    // 사무실 순서 1(A-1) 2(A-2) → 기사님이 바꿔 A-2 가 먼저
    const view = { plannedStart: 100, departedAt: null, returnAt: 900, allDone: false, stops: [stop(2, "A-2", 300), stop(1, "A-1", 500)] } as unknown as DriverView;
    const r = dayPlanTrip(1, view, [
      { name: "가창고", addr: "x", seqs: [1], items: ["제설제 20kg × 50포"] },
      { name: "나창고", addr: "y", seqs: [2, 1] },
    ]);
    expect(r.loads).toEqual([
      { name: "가창고", nums: [2], items: ["제설제 20kg × 50포"] },
      { name: "나창고", nums: [1, 2], items: [] },
    ]);
    expect(r.stops.map((s) => s.apt)).toEqual(["A-2", "A-1"]);
    expect(r.start).toBe(100);
    expect(r.back).toBe(900);
  });

  it("옛 링크(번호 없음)는 창고 이름만", () => {
    const view = { plannedStart: 0, departedAt: null, returnAt: 0, allDone: false, stops: [stop(1, "A-1", 0)] } as unknown as DriverView;
    expect(dayPlanTrip(1, view, [{ name: "가창고", addr: "x" }]).loads).toEqual([{ name: "가창고", nums: [], items: [] }]);
  });
});
