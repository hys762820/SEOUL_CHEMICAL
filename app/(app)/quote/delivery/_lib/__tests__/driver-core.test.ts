import { describe, expect, it } from "vitest";
import {
  applyLeg,
  claimLeg,
  computeRoute,
  customerText,
  handle,
  hhmm,
  newEffects,
  nextPendingSeq,
  placeOf,
  tick,
  unloadMin,
  type Ctx,
  type LinkRoute,
  type LinkStop,
} from "../driver-core";

// 가짜 자료만 쓴다 (가명 아파트 A-1 …, 가짜 번호)
const at = (h: number, m = 0) => Date.parse(`2026-12-10T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+09:00`);

const stop = (seq: number, apt: string, place: "지상" | "지하", driveMin: number, extra: Partial<LinkStop> = {}): LinkStop => ({
  seq,
  quoteNo: `Q-${seq}`,
  aptKey: `k${seq}`,
  apt,
  addr: `가상시 가상로 ${seq}`,
  items: "제설제 25kg×10포",
  place,
  tonbag: false,
  method: "수작업",
  window: null,
  tel: null,
  mobile: null,
  contact: null,
  driveMin,
  driveKm: null,
  driveSrc: "예시값",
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
  ...extra,
});

const route = (): LinkRoute => ({
  driver: "기사A",
  ton: 5,
  plannedStart: at(8),
  departedAt: null,
  backDriveMin: 20,
  stops: [stop(1, "A-1단지", "지하", 15), stop(2, "A-2단지", "지상", 12, { tonbag: true }), stop(3, "A-3단지", "지상", 10)],
});

const ctxAt = (now: number, samples: Record<string, number[]> = {}): Ctx => ({ now, samples, companyName: "회사", companyTel: "1588-0000", fx: newEffects() });

describe("하차 예상", () => {
  it("기록이 없으면 기본값 (지상 20, 지하 35, 톤백 +10)", () => {
    const r = route();
    expect(unloadMin(r.stops[0], {}).min).toBe(35);
    expect(unloadMin(r.stops[1], {}).min).toBe(30);
    expect(unloadMin(r.stops[2], {}).min).toBe(20);
  });
  it("기록이 있으면 평균", () => {
    expect(unloadMin(route().stops[0], { "k1|지하": [40, 50] })).toEqual({ min: 45, src: "기록 2회 평균" });
  });
  it("하차 장소 글자 → 지상/지하", () => {
    expect(placeOf("지하 주차장")).toBe("지하");
    expect(placeOf("지상 1곳")).toBe("지상");
    expect(placeOf("")).toBe("지상");
  });
});

describe("도착 예정 (출발 전)", () => {
  it("계획 출발 + 운전 + 하차, 마지막에 창고 복귀 운전", () => {
    const v = computeRoute(route(), at(7), {});
    expect(v.stops.map((s) => hhmm(s.eta!))).toEqual(["08:15", "09:02", "09:42"]);
    expect(hhmm(v.returnAt)).toBe("10:22");
    expect(v.stops[0].current).toBe(true);
  });
  it("약속 시간을 넘기면 표시", () => {
    const r = route();
    r.stops[1].window = { from: null, to: 9 * 60 };
    expect(computeRoute(r, at(7), {}).stops[1].promiseLate).toBe(true);
  });
});

describe("하루 흐름: 출발 → 안내 → 도착 → 출발(완료) → 다음", () => {
  it("알림 문구와 문자, 학습", () => {
    const r = route();
    const samples: Record<string, number[]> = {};

    let c = ctxAt(at(8, 5), samples);
    handle(r, "depart", null, null, "driver", c);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A 출발"]);
    expect(c.fx.messages.map((m) => m.kind)).toEqual(["depart", "depart", "depart"]);
    expect(c.fx.messages[0].text).toBe("[회사] 오늘 제설제 배송 차량이 출발했습니다. A-1단지는 1번째, 약 08:20 도착 예정입니다.");

    c = ctxAt(at(8, 6), samples);
    handle(r, "nav", 1, null, "driver", c);
    expect(c.fx.alerts).toEqual([]);
    expect(claimLeg(r, 1, c.now)).toEqual({ fromSeq: null, toSeq: 1 });
    expect(claimLeg(r, 1, c.now)).toBeNull(); // 같은 구간은 1번만

    c = ctxAt(at(8, 20), samples);
    handle(r, "arrive", 1, null, "driver", c);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · A-1단지 도착"]);

    c = ctxAt(at(9, 0), samples);
    handle(r, "done", 1, null, "driver", c);
    // 40분 걸림 → 학습, 다음 곳 도착 예정 = 09:00 + 12분
    expect(c.fx.samples).toEqual([{ aptKey: "k1", place: "지하", minutes: 40, at: at(9, 0) }]);
    expect(samples["k1|지하"]).toEqual([40]);
    expect(r.stops[0].unloadExpected).toBe(35);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · A-1단지 출발 → 다음 A-2단지 09:12 도착 예정"]);
    expect(c.fx.messages.map((m) => m.text)).toEqual(["[회사] A-1단지 제설제 하차가 완료되었습니다. 감사합니다."]);

    // 마지막 곳
    c = ctxAt(at(9, 12), samples);
    handle(r, "arrive", 2, null, "driver", c);
    c = ctxAt(at(9, 40), samples);
    handle(r, "done", 2, null, "driver", c);
    c = ctxAt(at(9, 50), samples);
    handle(r, "arrive", 3, null, "driver", c);
    c = ctxAt(at(10, 10), samples);
    handle(r, "done", 3, null, "driver", c);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · A-3단지 출발 → 마지막, 창고 복귀 10:30 예정"]);
    expect(computeRoute(r, c.now, samples).allDone).toBe(true);
  });

  it("도착 후 출발 버튼이 늦으면 경고", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    handle(r, "arrive", 1, null, "driver", ctxAt(at(8, 15)));
    tick(r, ctxAt(at(8, 16))); // 30분 전 문자 등은 여기서 끝냄
    const c = ctxAt(at(9, 6)); // 도착 + 하차 35분 + 15분 = 09:05 지남
    tick(r, c);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["⚠ 기사A · A-1단지 출발 버튼 없음 (도착 후 51분)"]);
  });

  it("다음 대기 배송지", () => {
    const r = route();
    r.stops[1].failedAt = at(9);
    expect(nextPendingSeq(r, 1)).toBe(3);
    expect(nextPendingSeq(r, 3)).toBeNull();
  });

  it("아파트 안내 문자는 배송지 휴대폰으로 (없으면 받는 번호 없음)", () => {
    const r = route();
    r.stops[0].mobile = "010-0000-0000";
    r.stops[0].tel = "010-0000-0000";
    const c = ctxAt(at(8));
    handle(r, "depart", null, null, "driver", c);
    expect(c.fx.messages.map((m) => m.to)).toEqual(["010-0000-0000", null, null]);
  });

  it("출발 버튼 없이 안내를 누르면 그 시각이 출발", () => {
    const r = route();
    const c = ctxAt(at(8, 10));
    handle(r, "nav", 1, null, "driver", c);
    expect(r.departedAt).toBe(at(8, 10));
    expect(c.fx.alerts[0].text).toBe("기사A 출발");
  });
});

describe("자동 완료", () => {
  it("다음 곳 안내를 누르면 앞 곳은 자동 완료 + ⚠ + 완료 문자, 학습 안 함", () => {
    const r = route();
    const samples: Record<string, number[]> = {};
    handle(r, "depart", null, null, "driver", ctxAt(at(8), samples));
    handle(r, "arrive", 1, null, "driver", ctxAt(at(8, 15), samples));
    const c = ctxAt(at(9, 1), samples);
    handle(r, "nav", 2, null, "driver", c);
    expect(r.stops[0].doneAuto).toBe(true);
    expect(c.fx.alerts).toEqual([{ at: at(9, 1), level: "warn", text: "⚠ 기사A · A-1단지 자동 완료 (버튼 없이 다음 배송지 안내 시작)" }]);
    expect(c.fx.messages.map((m) => m.kind)).toEqual(["done"]);
    expect(c.fx.events.map((e) => [e.type, e.actor])).toEqual([
      ["nav", "driver"],
      ["done", "auto"],
    ]);
    expect(c.fx.samples).toEqual([]);
  });
});

describe("늦음 경고와 30분 전 문자 (tick)", () => {
  it("예정 + 15분 지나도 도착이 없으면 1번만 경고", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    // 1번째 예정 08:15 → 08:31 에 경고
    let c = ctxAt(at(8, 29));
    tick(r, c);
    expect(c.fx.alerts).toEqual([]);
    c = ctxAt(at(8, 31));
    tick(r, c);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["⚠ 기사A · A-1단지 도착 버튼 없음 (예정 08:15, 16분 지남)"]);
    c = ctxAt(at(8, 40));
    tick(r, c);
    expect(c.fx.alerts).toEqual([]);
  });

  it("다음 곳 도착 예정이 30분 안이면 30분 전 문자 1번", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    let c = ctxAt(at(8, 1));
    tick(r, c);
    expect(c.fx.messages.map((m) => m.text)).toEqual(["[회사] 약 30분 후(08:15경) A-1단지에 도착 예정입니다."]);
    c = ctxAt(at(8, 2));
    tick(r, c);
    expect(c.fx.messages).toEqual([]);
  });

  it("출발 전에는 아무것도 안 함", () => {
    const c = ctxAt(at(12));
    tick(route(), c);
    expect(c.fx.alerts).toEqual([]);
    expect(c.fx.messages).toEqual([]);
  });
});

describe("도착 예정 변경 알림 (TMAP 재조회 때만)", () => {
  it("3분 넘게 늦어지면 warn, 시간 흐름만으로는 안 울림", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    let c = ctxAt(at(8));
    handle(r, "nav", 1, null, "driver", c);
    expect(c.fx.alerts).toEqual([]);
    c = ctxAt(at(8));
    applyLeg(r, 1, { min: 20, km: 9.5 }, c);
    expect(c.fx.alerts).toEqual([{ at: at(8), level: "warn", text: "기사A · A-1단지 도착 예정 08:15 → 08:20 (+5분, 교통)" }]);
    expect(r.stops[0].driveSrc).toMatch(/^TMAP 화물차/);
    // 2분만 바뀌면 조용히
    c = ctxAt(at(8));
    applyLeg(r, 1, { min: 22, km: 9.5 }, c);
    expect(c.fx.alerts).toEqual([]);
  });
  it("재조회 실패는 표시만", () => {
    const r = route();
    const c = ctxAt(at(8));
    applyLeg(r, 1, { error: "x" }, c);
    expect(r.stops[0].driveSrc).toBe("예시값 (재조회 실패: x)");
    expect(c.fx.alerts).toEqual([]);
  });
});

describe("못 내림과 문구", () => {
  it("못 내림 ⚠ 사유", () => {
    const r = route();
    const c = ctxAt(at(10, 52));
    handle(r, "fail", 3, "관리소 부재", "office", c);
    expect(c.fx.alerts[0]).toEqual({ at: at(10, 52), level: "warn", text: "⚠ 기사A · A-3단지 못 내림 (관리소 부재)" });
    expect(r.departedAt).toBeNull();
  });
  it("전날 안내와 받침", () => {
    expect(customerText("dayBefore", { apt: "A-1단지" }, 1, null, { name: "회사", tel: "1588-0000" })).toBe(
      "[회사] 내일 A-1단지에 제설제 배송 예정입니다. 하차 장소 확인 부탁드립니다. 문의 1588-0000",
    );
    expect(customerText("depart", { apt: "B마을" }, 2, at(9), { name: "회사", tel: "" })).toContain("B마을은 2번째, 약 09:00");
    expect(customerText("depart", { apt: "C-7" }, 1, at(9), { name: "회사", tel: "" })).toContain("C-7은(는)");
  });
  it("없는 배송지는 오류", () => {
    expect(() => handle(route(), "arrive", 9, null, "driver", ctxAt(at(8)))).toThrow("배송지 없음");
  });
});

describe("기사 휴식 (기사 화면 도착 예정)", () => {
  it("정해 둔 곳 하차 뒤에 쉰다", () => {
    const r = { ...route(), rest: { afterSeq: 2, len: 60 } };
    const v = computeRoute(r, at(7), {});
    expect(v.stops.map((s) => hhmm(s.eta!))).toEqual(["08:15", "09:02", "10:42"]);
    expect(v.stops[1].restAfter && [hhmm(v.stops[1].restAfter.from), hhmm(v.stops[1].restAfter.to)]).toEqual(["09:32", "10:32"]);
    expect(hhmm(v.returnAt)).toBe("11:22");
  });
  it("다음 곳에 이미 도착했으면 실제 시각대로 (휴식을 더하지 않음)", () => {
    const r = { ...route(), rest: { afterSeq: 2, len: 60 }, departedAt: at(8) };
    r.stops[0].doneAt = at(8, 50);
    r.stops[1].doneAt = at(9, 30);
    r.stops[2].arrivedAt = at(9, 40);
    const v = computeRoute(r, at(9, 45), {});
    expect(v.stops.every((s) => !s.restAfter)).toBe(true);
    expect(hhmm(v.stops[2].eta!)).toBe("09:40");
  });
  it("마지막 곳 뒤에 쉬면 창고 복귀가 늦어진다", () => {
    const r = { ...route(), rest: { afterSeq: 3, len: 60 } };
    const v = computeRoute(r, at(7), {});
    expect(v.stops[2].restAfter).not.toBeNull();
    expect(hhmm(v.returnAt)).toBe("11:22");
  });
});
