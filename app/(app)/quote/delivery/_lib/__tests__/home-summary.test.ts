import { describe, expect, it } from "vitest";
import { dayDetail } from "../home-summary";
import type { OfficeLinkView } from "../driver-view";
import type { LockedTrip } from "../locks";

const T = (hm: string) => Date.parse(`2099-01-10T${hm}:00+09:00`);
const stop = (apt: string, o: { eta?: string; done?: string; failed?: string; cancel?: boolean }) =>
  ({ apt, eta: o.eta ? T(o.eta) : null, doneAt: o.done ? T(o.done) : null, failedAt: o.failed ? T(o.failed) : null, failReason: o.cancel ? "[빠짐] 일정 변경" : o.failed ? "받는 사람 없음" : null }) as unknown as OfficeLinkView["stops"][number];
const view = (token: string, driver: string, start: string, stops: OfficeLinkView["stops"], departed = false) =>
  ({ token, driver, ton: 5, plannedStart: T(start), departedAt: departed ? T(start) : null, allDone: false, truckId: driver, stopKey: token, stops }) as unknown as OfficeLinkView;

describe("홈 배차: 곳별 시각 · 기사별 회전 (dayDetail)", () => {
  it("곳은 시각 순, 기사 회전은 출발 순, 안 보낸 노선은 미전달", () => {
    const views = [
      view("t2", "기사A", "13:00", [stop("A-3", { eta: "13:40" })]),
      view("t1", "기사A", "08:00", [stop("A-1", { done: "09:00" }), stop("A-2", { failed: "10:00" })], true),
    ];
    const unsent: LockedTrip[] = [{ truckId: "b", driverName: "기사B", capacityKg: 4500, tripNo: 1, regionId: "", stops: [{ keys: ["Q-1"], pieceKg: 100 }] }];
    const d = dayDetail(unsent, views, new Set());
    expect(d.stops_.map((s) => `${s.time} ${s.place} ${s.status}`)).toEqual(["09:00 A-1 done", "10:00 A-2 failed", "13:40 A-3 pending"]);
    expect(d.trips_).toEqual([
      { driver: "기사A", vehicle: "5톤", trip: 1, stops: 2, done: 1, failed: 1, status: "finished", sent: true, next: null },
      { driver: "기사A", vehicle: "5톤", trip: 2, stops: 1, done: 0, failed: 0, status: "ready", sent: true, next: { time: "13:40", place: "A-3" } },
      { driver: "기사B", vehicle: "4.5톤", trip: 1, stops: 1, done: 0, failed: 0, status: "ready", sent: false, next: null },
    ]);
  });
  it("일정 변경으로 뺀 곳은 세지 않고, 보낸 뒤 바뀐 노선은 미전달", () => {
    const d = dayDetail([], [view("t1", "기사A", "08:00", [stop("A-1", { eta: "09:00" }), stop("A-2", { cancel: true, failed: "08:30" })], true)], new Set(["t1"]));
    expect(d.stops_).toHaveLength(1);
    expect(d.trips_[0]).toMatchObject({ stops: 1, failed: 0, status: "driving", sent: false });
  });
});
