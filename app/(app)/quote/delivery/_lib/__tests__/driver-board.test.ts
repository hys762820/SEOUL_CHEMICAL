import { describe, expect, it } from "vitest";
import { boardLine, legPercent, whereText } from "../driver-board";
import { handle, newEffects, type Ctx, type LinkRoute, type LinkStop } from "../driver-core";
import { officeView } from "../driver-view";

// 가짜 자료만 (가명 A-1 …)
const at = (h: number, m = 0) => Date.parse(`2026-12-10T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+09:00`);

const stop = (seq: number, apt: string, driveMin: number): LinkStop => ({
  seq,
  quoteNo: `Q-${seq}`,
  aptKey: `k${seq}`,
  apt,
  addr: "가상시",
  items: "제설제",
  place: "지상",
  tonbag: false,
  method: "",
  window: null,
  tel: null,
  mobile: null,
  contact: null,
  driveMin,
  driveKm: null,
  driveSrc: "",
  arrivedAt: null,
  doneAt: null,
  doneAuto: false,
  failedAt: null,
  failReason: null,
  legLiveAt: null,
  lastEta: null,
  lateAlerted: false,
  unloadExpected: null,
  sent: {},
});

const route = (): LinkRoute => ({
  driver: "기사A",
  ton: 5,
  plannedStart: at(8),
  departedAt: null,
  backDriveMin: 30,
  stops: [stop(1, "A-1", 20), stop(2, "A-2", 10), stop(3, "A-3", 0)],
});
const ctx = (now: number): Ctx => ({ now, samples: {}, companyName: "회사", companyTel: "0", fx: newEffects() });
const view = (r: LinkRoute, now: number) =>
  officeView(r, { token: "t", tripId: "1", truckId: null, expiresAt: 0, stopKey: "", hasPhone: false, deliveryDate: "2026-12-10" }, now, {});

describe("상황판 한 줄", () => {
  it("출발 전", () => {
    const b = boardLine(view(route(), at(7)), at(7));
    expect(b.where).toBe("출발 전 · 08:00 출발 예정");
    expect(b.dots.map((d) => d.kind)).toEqual(["left", "left", "left"]);
    expect([b.done, b.total]).toEqual([0, 3]);
    expect(b.status).toEqual({ kind: "ok", text: "정상" });
  });

  it("창고에서 첫 곳으로 이동 중 (진행률)", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    const b = boardLine(view(r, at(8, 12)), at(8, 12));
    expect(b.where).toBe("창고 → A-1 이동 중 · 약 60% · 08:20 예정");
    expect(b.dots[0].kind).toBe("moving");
  });

  it("도착해 있음 → 출발해 다음 곳으로", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    handle(r, "arrive", 1, null, "driver", ctx(at(8, 20)));
    expect(whereText(view(r, at(8, 25)), at(8, 25))).toBe("A-1에 있음 (08:20 도착)");
    expect(boardLine(view(r, at(8, 25)), at(8, 25)).dots[0].kind).toBe("here");
    handle(r, "done", 1, null, "driver", ctx(at(8, 40)));
    const b = boardLine(view(r, at(8, 45)), at(8, 45));
    expect(b.where).toBe("A-1 → A-2 이동 중 · 약 50% · 08:50 예정");
    expect(b.dots.map((d) => d.kind)).toEqual(["done", "moving", "left"]);
    expect(b.done).toBe(1);
  });

  it("구간 시간이 없으면 % 생략", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    handle(r, "done", 2, null, "driver", ctx(at(9)));
    const v = view(r, at(9, 1));
    expect(whereText(v, at(9, 1))).toBe("A-2 → A-3 이동 중 · 09:01 예정");
    expect(boardLine(v, at(9, 1)).status).toEqual({ kind: "auto", text: "⚠ 자동 완료" });
  });

  it("마지막 곳 출발 후 복귀 중 → 완료", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    handle(r, "fail", 2, "부재", "driver", ctx(at(8, 50)));
    handle(r, "done", 3, null, "driver", ctx(at(9)));
    const b = boardLine(view(r, at(9, 10)), at(9, 10));
    expect(b.where).toBe("창고로 복귀 중 · 09:30 예정");
    expect(b.dots.map((d) => d.kind)).toEqual(["done", "failed", "done"]);
    expect(b.status.text).toBe("⚠ 못 내림");
    expect(whereText(view(r, at(10)), at(10))).toBe("완료");
  });

  it("늦음 N분", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    // 08:20 예정, 08:40 이면 20분 지남
    expect(boardLine(view(r, at(8, 40)), at(8, 40)).status).toEqual({ kind: "late", text: "⚠ 늦음 20분" });
  });

  it("진행률은 0~95%", () => {
    expect(legPercent(at(9), at(8), 10)).toBe(95);
    expect(legPercent(at(8), at(8, 5), 10)).toBe(0);
    expect(legPercent(at(8), at(8), 0)).toBeNull();
  });
});
