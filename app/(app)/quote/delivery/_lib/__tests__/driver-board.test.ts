import { describe, expect, it } from "vitest";
import { boardLine, messageState, messageTo, whereText } from "../driver-board";
import { finishAllByOffice, handle, newEffects, type Ctx, type LinkRoute, type LinkStop } from "../driver-core";
import { finishedRoute, officeView } from "../driver-view";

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
    const v = view(route(), at(7));
    const b = boardLine(v, at(7));
    // 출발 전에는 '지금 어디'가 없다 (출발 · 복귀 시각은 머리줄에)
    expect(b.where).toBe("");
    expect(b.dots.map((d) => d.kind)).toEqual(["left", "left", "left"]);
    expect([b.done, b.total]).toEqual([0, 3]);
    expect(b.status).toEqual({ kind: "ok", text: "정상" });
  });

  it("창고에서 첫 곳으로 이동 중 (진행률 % 는 안 보임)", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    const b = boardLine(view(r, at(8, 12)), at(8, 12));
    expect(b.where).toBe("A-1로 가는 중 · 08:20 도착 예정");
    expect(b.dots[0].kind).toBe("moving");
  });

  it("도착해 있음 → 출발해 다음 곳으로", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    handle(r, "arrive", 1, null, "driver", ctx(at(8, 20)));
    expect(whereText(view(r, at(8, 25)), at(8, 25))).toBe("A-1 하차 중 (08:20 도착)");
    expect(boardLine(view(r, at(8, 25)), at(8, 25)).dots[0].kind).toBe("here");
    handle(r, "done", 1, null, "driver", ctx(at(8, 40)));
    const b = boardLine(view(r, at(8, 45)), at(8, 45));
    expect(b.where).toBe("A-2로 가는 중 · 08:50 도착 예정");
    // 받침에 따라 로 / 으로
    expect(whereText({ ...view(r, at(8, 45)), stops: view(r, at(8, 45)).stops.map((s, i) => (i === 1 ? { ...s, apt: "토평동양" } : s)) }, at(8, 45))).toBe("토평동양으로 가는 중 · 08:50 도착 예정");
    expect(b.dots.map((d) => d.kind)).toEqual(["done", "moving", "left"]);
    expect(b.done).toBe(1);
  });

  it("앞 곳을 건너뛰고 다음 곳으로", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    handle(r, "done", 2, null, "driver", ctx(at(9)));
    const v = view(r, at(9, 1));
    expect(whereText(v, at(9, 1))).toBe("A-3로 가는 중 · 09:01 도착 예정");
    expect(boardLine(v, at(9, 1)).status).toEqual({ kind: "auto", text: "자동 완료" });
  });

  it("마지막 곳 출발 후 복귀 중 → 완료", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    handle(r, "fail", 2, "부재", "driver", ctx(at(8, 50)));
    handle(r, "done", 3, null, "driver", ctx(at(9)));
    const b = boardLine(view(r, at(9, 10)), at(9, 10));
    expect(b.where).toBe("창고로 돌아가는 중");
    expect(b.dots.map((d) => d.kind)).toEqual(["done", "failed", "done"]);
    expect(b.status.text).toBe("못 내림");
    expect(whereText(view(r, at(10)), at(10))).toBe("완료");
    // 그날 마지막 운행이면 창고로 안 가고 퇴근: 마지막 곳 끝나면 바로 완료
    expect(boardLine(view(r, at(9, 10)), at(9, 10), true).where).toBe("완료");
  });

  it("늦음 N분", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    // 08:20 예정, 08:40 이면 20분 지남
    expect(boardLine(view(r, at(8, 40)), at(8, 40)).status).toEqual({ kind: "late", text: "늦음 20분" });
  });

});

describe("시간 지남 · 다 끝남으로 처리", () => {
  it("복귀 예정 + 30분이 지났는데 버튼 기록이 없으면 '시간 지남'", () => {
    const r = route();
    const v0 = view(r, at(8, 10));
    expect(boardLine(v0, at(8, 10)).status.kind).toBe("ok");
    const late = at(14);
    const b = boardLine(view(r, late), late);
    expect(b.status).toEqual({ kind: "overdue", text: "시간 지남" });
    expect(b.where).toContain("버튼 기록 없음");
  });

  it("[다 끝남으로 처리]: 남은 곳 모두 완료, 문자는 안 보냄, 끝난 노선이 됨", () => {
    const r = route();
    const c = ctx(at(14));
    expect(finishAllByOffice(r, c)).toBe(3);
    expect(r.departedAt).toBe(at(8));
    expect(r.stops.every((s) => s.doneAt != null && !s.doneAuto)).toBe(true);
    expect(c.fx.messages).toHaveLength(0);
    const v = view(r, at(14));
    expect(v.allDone).toBe(true);
    expect(boardLine(v, at(14)).status.kind).toBe("ok");
  });
});

describe("확인 필요 (기록 없음)", () => {
  it("출발 예정 + 30분이 지났는데 출발 기록이 없으면 '출발 기록 없음'", () => {
    const r = route();
    expect(boardLine(view(r, at(8, 20)), at(8, 20)).status.kind).toBe("ok");
    expect(boardLine(view(r, at(8, 40)), at(8, 40)).status).toEqual({ kind: "check", text: "확인 필요 · 출발 기록 없음" });
  });

  it("약속 끝이 지났는데 그곳 기록이 없으면 '약속 시간 지남', [이대로 확정]한 곳은 빼고", () => {
    const r = route();
    r.stops[1].window = { from: null, to: 9 * 60 };
    handle(r, "depart", null, null, "driver", ctx(at(8)));
    expect(boardLine(view(r, at(9, 5)), at(9, 5)).status.text).toBe("확인 필요 · 약속 시간 지남 (A-2)");
    r.stops[1].lateOk = "아파트에 늦는다고 알림";
    expect(boardLine(view(r, at(9, 5)), at(9, 5)).status.kind).not.toBe("check");
  });
});

describe("배송 완료 기록", () => {
  it("다 끝나야 기록이 생기고, 못 내림·빠짐·이유가 남는다 (주소 없음)", () => {
    const r = route();
    expect(finishedRoute(r)).toBeNull();
    const c = ctx(at(9));
    handle(r, "done", 1, null, "driver", c);
    handle(r, "fail", 2, "받는 사람 없음", "office", c);
    handle(r, "fail", 3, "[빠짐] 일정 변경 (사무실)", "office", c);
    const h = finishedRoute(r)!;
    expect(h.finishedAt).toBe(at(9));
    expect(h.stops.map((s) => s.result)).toEqual(["done", "failed", "skipped"]);
    expect(h.stops[1].note).toBe("받는 사람 없음");
    expect(h.stops[2].note).toBe("일정 변경 (사무실)");
    expect(JSON.stringify(h)).not.toContain("가상시");
  });
});

describe("고객 문자 탭: 상태와 받는 곳", () => {
  it("보냄 · 모의 · 못 보냄 · 수신거부 · 번호 없음", () => {
    expect(messageState({ channel: "sms", ok: true, result: "보냄" })).toBe("sent");
    expect(messageState({ channel: "mock", ok: true, result: "모의 발송" })).toBe("mock");
    expect(messageState({ channel: "sms", ok: false, result: "발신번호 미등록" })).toBe("fail");
    expect(messageState({ channel: "mock", ok: false, result: "수신거부한 번호라 안 보냄" })).toBe("optout");
    expect(messageState({ channel: "mock", ok: false, result: "받는 번호 없음" })).toBe("nonum");
    expect(messageState({ channel: "mock", ok: true, result: "받는 번호 없음 · 모의 발송" })).toBe("nonum");
  });
  it("받는 곳 글에서 배송지와 끝자리", () => {
    expect(messageTo("A-1단지 담당자 010-****-0001")).toEqual({ apt: "A-1단지", tail: "0001" });
    expect(messageTo("A-2단지 담당자 (번호 없음)")).toEqual({ apt: "A-2단지", tail: null });
    expect(messageTo(" 담당자 010-****-0002")).toEqual({ apt: "(배송지)", tail: "0002" });
  });
});
