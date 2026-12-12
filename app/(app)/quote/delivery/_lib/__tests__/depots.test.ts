import { describe, expect, it } from "vitest";
import { applyDepots, bestOrder, depotTimes, type DepotAt } from "../depots";
import type { Leg } from "../types";

// 가짜 창고 · 가짜 좌표만 쓴다
const A: DepotAt = { id: "a", name: "A창고", address: "가짜시 가짜로 1", isDefault: true, coord: { lat: 37.3, lng: 126.7 } };
const B: DepotAt = { id: "b", name: "B창고", address: "가짜시 가짜로 2", isDefault: false, coord: { lat: 37.6, lng: 127.0 } };
const coords: Record<string, { lat: number; lng: number }> = { s1: { lat: 37.31, lng: 126.71 }, s2: { lat: 37.32, lng: 126.72 }, s3: { lat: 37.59, lng: 126.99 } };
const leg = (min: number): Leg => ({ distanceM: min * 500, durationMin: min });
type Place = { id: string; name: string; address: string };
type Trip = { id: string; truckId: string; tripNo: number; stops: { stopId: string }[]; legs: Leg[]; depot?: Place; end?: Place; depotPick?: string; pickups?: Place[]; depotVisits?: { id: string; driveMin: number }[] };
const trip = (id: string, tripNo: number, stops: string[]): Trip => ({ id, truckId: "k", tripNo, stops: stops.map((stopId) => ({ stopId })), legs: [leg(11), ...stops.slice(1).map(() => leg(5)), leg(12)] });
const coordOf = (id: string) => coords[id];

describe("품목 창고로 운행 창고 정하기", () => {
  const need: Record<string, string[]> = { s1: ["a"], s2: ["a"], s3: ["b"] };
  const needOf = (id: string) => need[id] ?? [];

  it("모두 A창고 물건이면 A에서 출발, 기준 창고면 받은 구간 그대로", () => {
    const out = applyDepots([trip("t1", 1, ["s1", "s2"])], { depots: [A, B], baseId: "a", coordOf, needOf });
    expect(out[0].depot?.id).toBe("a");
    expect(out[0].pickups).toBeUndefined();
    expect(out[0].legs[0].durationMin).toBe(11);
    expect(out[0].end?.id).toBe("a");
  });

  it("B창고 물건만이면 B에서 출발 (기준이 A라도)", () => {
    const out = applyDepots([trip("t1", 1, ["s3"])], { depots: [A, B], baseId: "a", coordOf, needOf });
    expect(out[0].depot?.id).toBe("b");
    expect(out[0].legs[0].durationMin).toBeLessThan(5); // B 바로 옆
  });

  it("A · B 둘 다면: 첫 곳에서 먼 창고부터 → 가까운 창고 들러 싣고 → 배달, 싣는 시간 더함", () => {
    // 첫 곳 s1 은 A 옆 → B 먼저, A 마지막
    const out = applyDepots([trip("t1", 1, ["s1", "s3"])], { depots: [A, B], baseId: "a", coordOf, needOf, loadMin: 20 });
    expect(out[0].depot?.id).toBe("b");
    expect(out[0].pickups?.map((p) => p.id)).toEqual(["a"]);
    expect(out[0].legs[0].durationMin).toBeGreaterThan(20);
  });

  it("같은 기사 1차 → 2차: 1차 마지막 곳에서 2차 출발 창고로", () => {
    const t1 = { ...trip("t1", 1, ["s1"]), truckId: "k" };
    const t2 = { ...trip("t2", 2, ["s3"]), truckId: "k" };
    const out = applyDepots([t1, t2], { depots: [A, B], baseId: "a", coordOf, needOf });
    expect(out[0].end?.id).toBe("b");
    expect(out[1].depot?.id).toBe("b");
  });

  it("배차 결과에서 고른 출발 창고가 먼저, 나머지는 들러 싣기", () => {
    const out = applyDepots([{ ...trip("t1", 1, ["s1", "s3"]), depotPick: "a" }], { depots: [A, B], baseId: "a", coordOf, needOf });
    expect(out[0].depot?.id).toBe("a");
    expect(out[0].pickups?.map((p) => p.id)).toEqual(["b"]);
  });

  it("창고를 안 고른 운행은 기준 창고, 목록이 비면 코드의 창고", () => {
    expect(applyDepots([trip("t1", 1, ["s9"])], { depots: [A, B], baseId: "b", coordOf, needOf })[0].depot?.id).toBe("b");
    expect(applyDepots([trip("t1", 1, ["s1"])], { depots: [], coordOf })[0].depot?.id).toBe("builtin");
  });

  it("다시 기준 창고로 돌리면 받아 둔 구간", () => {
    const once = applyDepots([trip("t1", 1, ["s3"])], { depots: [A, B], baseId: "a", coordOf, needOf });
    const back = applyDepots(once, { depots: [A, B], baseId: "a", coordOf, needOf: () => ["a"] });
    expect(back[0].legs[0].durationMin).toBe(11);
  });

  it("bestOrder: 마지막 창고가 첫 곳에 가장 가깝다", () => {
    expect(bestOrder([A, B], coords.s1, null).map((d) => d.id)).toEqual(["b", "a"]);
    expect(bestOrder([A, B], coords.s3, null).map((d) => d.id)).toEqual(["a", "b"]);
  });
});

describe("창고 상차 시간", () => {
  const H = (h: number, m = 0) => h * 60 + m;
  const a = { ...A, hours: { from: H(7), to: H(17) }, lunch: { from: H(12), to: H(13) }, loadMin: 30 };
  const b = { ...B, hours: { from: H(9), to: H(16) }, loadMin: 20 };
  const free = { ...A, id: "f", hours: null, lunch: null };

  it("시간 제한 없음이면 기다림도 알림도 없음", () => {
    expect(depotTimes(H(5), [{ id: "f", driveMin: 0 }], [free], 30)).toEqual({ wait: 0, startWait: 0, notes: [], steps: [{ id: "f", name: free.name, min: H(5) }] });
  });

  it("출발 창고가 열기 전이면 열 때부터 싣고 늦게 출발", () => {
    // 07:00 출발이면 06:30부터 실어야 하는데 07:00에 염 → 30분 기다림
    const r = depotTimes(H(7), [{ id: "a", driveMin: 0 }], [a], 30);
    expect(r.wait).toBe(30);
    expect(r.notes[0]).toMatchObject({ kind: "wait", min: 30, until: H(7) });
  });

  it("들르는 창고: 열기 전 도착은 기다리고, 점심이면 점심 끝까지", () => {
    // 08:00 A 출발 → 30분 운전 → B 08:30 도착, 09:00 염 → 30분
    expect(depotTimes(H(8), [{ id: "a", driveMin: 0 }, { id: "b", driveMin: 30 }], [a, b], 30).wait).toBe(30);
    // 13:00 출발이면 12:30부터 실어야 하는데 점심 → 13:00까지 30분
    expect(depotTimes(H(13), [{ id: "a", driveMin: 0 }], [a], 30).wait).toBe(30);
  });

  it("창고마다 시각: 출발 창고는 떠나는 시각, 들르는 창고는 도착 시각", () => {
    // 08:00 A 출발 → 30분 운전 → B 08:30 도착
    const r = depotTimes(H(8), [{ id: "a", driveMin: 0 }, { id: "b", driveMin: 30 }], [a, b], 30);
    expect(r.steps).toEqual([
      { id: "a", name: a.name, min: H(8) },
      { id: "b", name: b.name, min: H(8, 30) },
    ]);
  });

  it("마감 뒤 도착은 closed", () => {
    const r = depotTimes(H(15, 50), [{ id: "a", driveMin: 0 }, { id: "b", driveMin: 30 }], [a, b], 30);
    expect(r.notes.find((n) => n.kind === "closed")).toMatchObject({ name: "B창고", min: 20, until: H(16) });
  });

  it("applyDepots 가 들르는 창고 순서와 운전 시간을 남긴다", () => {
    const out = applyDepots([trip("t1", 1, ["s1", "s3"])], { depots: [A, B], baseId: "a", coordOf, needOf: (id) => (id === "s3" ? ["b"] : ["a"]) });
    expect(out[0].depotVisits?.map((v) => v.id)).toEqual(["b", "a"]);
    expect(out[0].depotVisits?.[0].driveMin).toBe(0);
    expect(out[0].depotVisits?.[1].driveMin).toBeGreaterThan(0);
  });
});
