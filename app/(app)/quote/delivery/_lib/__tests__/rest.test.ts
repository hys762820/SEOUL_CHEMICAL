import { describe, expect, it } from "vitest";
import { planDay, timeline } from "../dispatch";
import { daySchedule } from "../fleet";
import type { TimeWindow } from "../time-window";
import type { Leg } from "../types";

const legs = (...m: number[]): Leg[] => m.map((durationMin) => ({ distanceM: 0, durationMin }));
const REST = { from: 11 * 60, to: 14 * 60, len: 60 };
type T = { legs: Leg[]; unload: number[]; win?: (TimeWindow | null)[] };
const day = (trips: T[], firstStart: number, rest = REST) =>
  planDay({ count: trips.length, firstStart, reloadMin: 30, rest, tl: (i, start, spot) => timeline(start, trips[i].legs, trips[i].unload, trips[i].win, spot) });

describe("노선 시간표에 쉬는 자리 넣기", () => {
  it("정한 곳 하차를 마치고 바로 쉰다", () => {
    const t = timeline(600, legs(60, 60, 60, 30), [30, 30, 30], undefined, { afterStop: 1, len: 60 });
    expect(t.rest).toEqual({ afterStop: 1, from: 780, to: 840 });
    expect(t.arrive).toEqual([660, 750, 900]);
    expect(t.back).toBe(960);
  });
});

describe("기사 하루에서 쉬는 자리 고르기 (11:00~14:00 사이 1시간)", () => {
  it("약속이 없으면 12시에 가장 가까운 자리", () => {
    const d = day([{ legs: legs(60, 60, 60, 30), unload: [30, 30, 30] }], 600);
    expect(d.rest).toEqual({ trip: 0, afterStop: 0, from: 690, to: 750 });
    expect(d.issue).toBeNull();
  });
  it("약속에 지장 없는 자리로 미룬다", () => {
    // 둘째 곳 희망 ~13:00: 첫 곳 뒤에 쉬면 13:30 도착이라 늦음 → 둘째 곳 뒤(13:00)에 쉰다
    const d = day([{ legs: legs(60, 60, 60, 30), unload: [30, 30, 30], win: [null, { from: null, to: 780 }, null] }], 600);
    expect(d.rest).toMatchObject({ trip: 0, afterStop: 1 });
    expect(d.issue).toBeNull();
  });
  it("창고에서 다시 실으면서 쉬면 하루가 빨리 끝나므로 그쪽", () => {
    const one = { legs: legs(60, 60), unload: [30] };
    const d = day([one, one], 600);
    expect(d.rest).toEqual({ trip: 1, afterStop: null, from: 750, to: 810 });
    expect(d.starts).toEqual([600, 810]);
  });
  it("범위 안에서 쉬면 약속에 늦으면, 약속이 먼저: 범위 밖 가장 가까운 자리에서 쉬고 이유를 남긴다", () => {
    // 점심때 11:00~12:40. 그 안 자리는 첫 곳 뒤(11:30)뿐인데 거기서 쉬면 둘째 곳 희망 ~12:40 넘음
    // → 마지막 곳 뒤는 안 쉬므로 창고 복귀(14:00)에 쉼
    const d = day([{ legs: legs(60, 60, 60), unload: [30, 30], win: [null, { from: null, to: 760 }] }], 600, { from: 660, to: 760, len: 60 });
    expect(d.rest).toEqual({ trip: 1, afterStop: null, from: 840, to: 900 });
    expect(d.issue).toEqual({ kind: "promise", trip: 0, stop: 1 });
    expect(d.tls[0].late.every((x) => x === 0)).toBe(true);
  });
  it("범위 안에 하차·창고 도착이 없으면 (계속 운전) 범위 밖 가장 가까운 자리", () => {
    // 10:00 하차 뒤 → 15:00 창고 복귀. 점심때 전 자리(10시)보다 뒤 자리(15시)
    const d = day([{ legs: legs(30, 300), unload: [30] }], 540);
    expect(d.issue).toEqual({ kind: "driving" });
    expect(d.rest).toEqual({ trip: 1, afterStop: null, from: 900, to: 960 });
  });
  it("점심때 안에 쉬기 시작하면 끝나는 시각이 넘어가도 정상 (창고 14:00~15:00)", () => {
    const d = day([{ legs: legs(30, 30), unload: [30] }], 750);
    expect(d.rest).toEqual({ trip: 1, afterStop: null, from: 840, to: 900 });
    expect(d.issue).toBeNull();
  });
  it("노선의 마지막 곳 하차 뒤에는 안 쉬고 창고에 와서 쉰다 (하루가 같거나 일찍 끝남)", () => {
    // 1노선 10:54 복귀 → 2노선 12:07 도착 · 12:37 하차 끝 · 13:15 복귀. 예전엔 12:37 현장에서 쉬고 14:15 복귀
    const d = day([{ legs: legs(60, 60), unload: [30] }, { legs: legs(43, 38), unload: [30] }], 480);
    expect(d.rest?.afterStop).toBeNull();
    expect(d.rest?.trip).toBe(2);
    expect(d.tls[1].rest).toBeNull();
    expect(d.tls[1].back).toBe(d.starts[1] + 43 + 30 + 38);
  });
  it("운행 중간 곳 하차 뒤는 그대로 거기서 쉰다", () => {
    const d = day([{ legs: legs(60, 60, 60, 30), unload: [30, 30, 30] }], 600);
    expect(d.rest).toMatchObject({ trip: 0, afterStop: 0 });
  });
  it("휴식 범위 전에 하루가 끝나면 안 쉰다", () => {
    const d = day([{ legs: legs(30, 30), unload: [30] }], 480);
    expect(d.rest).toBeNull();
    expect(d.issue).toBeNull();
  });
});

describe("확정 노선의 휴식 자리는 고정", () => {
  const one = { legs: legs(60, 60, 60), unload: [30, 30] };
  const tl = (_id: string, start: number, spot: Parameters<typeof timeline>[4]) => timeline(start, one.legs, one.unload, undefined, spot);
  it("12시에 가장 가까운 자리 (1노선 첫 곳 하차 뒤 11:30)", () => {
    const s = daySchedule([{ id: "a", truckId: "k", tripNo: 1 }, { id: "b", truckId: "k", tripNo: 2 }], 600, 30, REST, tl);
    expect(s.a.spot).toEqual({ afterStop: 0, len: 60 });
    expect(s.b.depotRest).toBeNull();
  });
  it("1노선을 확정하면 1노선만으로 정한 휴식 자리를 그대로 두고, 그 안에서 쉬었으면 2노선에선 안 쉰다", () => {
    const s = daySchedule([{ id: "a", truckId: "k", tripNo: 1, locked: true }, { id: "b", truckId: "k", tripNo: 2 }], 600, 30, REST, tl);
    const alone = daySchedule([{ id: "a", truckId: "k", tripNo: 1 }], 600, 30, REST, tl);
    expect(s.a).toMatchObject({ start: alone.a.start, spot: alone.a.spot });
    expect(s.a.spot).not.toBeNull();
    expect(s.b.spot).toBeNull();
    expect(s.b.depotRest).toBeNull();
  });
});

describe("약속까지 오래 기다리면 늦게 출발", () => {
  const NO_REST = { from: 660, to: 840, len: 0 };
  it("기다리는 만큼 미루고 복귀는 그대로", () => {
    const d = day([{ legs: legs(80, 60, 60), unload: [30, 30], win: [null, { from: 900, to: 930 }] }], 480, NO_REST);
    expect(d.starts).toEqual([730]);
    expect(d.tls[0].wait).toEqual([0, 0]);
    expect(d.tls[0].back).toBe(990);
  });
  it("앞 곳 약속 끝을 넘지 않을 만큼만", () => {
    const d = day([{ legs: legs(80, 60, 60), unload: [30, 30], win: [{ from: null, to: 600 }, { from: 900, to: 930 }] }], 480, NO_REST);
    expect(d.starts).toEqual([520]);
    expect(d.tls[0].late).toEqual([0, 0]);
  });
  it("30분 안쪽 기다림은 그대로", () => {
    const d = day([{ legs: legs(60, 60), unload: [30], win: [{ from: 560, to: 600 }] }], 480, NO_REST);
    expect(d.starts).toEqual([480]);
  });
  it("앞 곳 대기가 짧아도 뒤 곳에서 오래 기다리면 미룬다", () => {
    // 1번 10~14시(출발 9:10이면 5분 대기), 2번 12:30~ (109분 대기) → 앞 곳 대기 5분만 보고 멈추면 안 됨
    const d = day([{ legs: legs(45, 11, 40), unload: [30, 30], win: [{ from: 600, to: 840 }, { from: 750, to: 840 }] }], 550, NO_REST);
    expect(d.starts[0]).toBeGreaterThan(550);
    expect(Math.max(...d.tls[0].wait)).toBeLessThan(30);
    expect(d.tls[0].late).toEqual([0, 0]);
    expect(d.tls[0].back).toBe(820);
  });
});

describe("확정할 때 고정한 출발 시각", () => {
  const NO_REST = { from: 660, to: 840, len: 0 };
  const T = { legs: legs(60, 60), unload: [30], win: [null] as (TimeWindow | null)[] };
  const tl = (id: string, start: number, spot: Parameters<typeof timeline>[4]) => timeline(start, T.legs, T.unload, T.win, spot);
  it("고정한 시각에 나간다 (늦추기 · 당기기 없이)", () => {
    const s = daySchedule([{ id: "a", truckId: "k", tripNo: 1, locked: true }], 480, 30, NO_REST, tl, () => 540);
    expect(s.a.start).toBe(540);
    expect(s.a.pinned).toBe(540);
  });
  it("앞 회전이 늦게 오면 고정한 시각보다 늦게 (화면이 알림)", () => {
    const s = daySchedule(
      [
        { id: "a", truckId: "k", tripNo: 1, locked: true },
        { id: "b", truckId: "k", tripNo: 2, locked: true },
      ],
      480, 30, NO_REST, tl, (id) => (id === "b" ? 560 : undefined),
    );
    expect(s.b.start).toBe(660);
    expect(s.b.start > s.b.pinned!).toBe(true);
  });
});
