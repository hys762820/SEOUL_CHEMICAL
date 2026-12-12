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
  promiseLateSeqs,
  relegs,
  reorderRest,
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

describe("기사님이 순서 바꾸기 (접힌 카드 누름 = pick)", () => {
  const seqs = (r: LinkRoute) => r.stops.map((s) => s.seq);
  it("고른 곳이 지금 곳 자리로, 나머지는 뒤로. 앞 곳을 자동 완료하지 않고 출발로 치지 않는다", () => {
    const r = route();
    const c = ctxAt(at(7, 50));
    handle(r, "pick", 3, null, "driver", c);
    expect(seqs(r)).toEqual([3, 1, 2]);
    expect(r.stops.every((s) => s.doneAt == null)).toBe(true);
    expect(r.departedAt).toBeNull();
    expect(computeRoute(r, at(7, 50), {}).stops[0]).toMatchObject({ seq: 3, current: true });
    // 출발 전에는 사무실에 하나하나 알리지 않는다
    expect(c.fx.alerts).toHaveLength(0);
  });
  it("끝난 곳은 그대로 앞에 두고, 안 끝난 첫 자리로 옮긴다", () => {
    const r = route();
    r.departedAt = at(8);
    r.stops[0].doneAt = at(8, 40);
    handle(r, "pick", 3, null, "driver", ctxAt(at(8, 45)));
    expect(seqs(r)).toEqual([1, 3, 2]);
  });
  it("지금 곳에서 하차 중이면 그 곳은 두고 바로 다음으로", () => {
    const r = route();
    r.departedAt = at(8);
    r.stops[0].arrivedAt = at(8, 15);
    handle(r, "pick", 3, null, "driver", ctxAt(at(8, 20)));
    expect(seqs(r)).toEqual([1, 3, 2]);
    expect(r.stops[0].doneAt).toBeNull();
  });
  it("하차 중인 곳은 고를 수 없다", () => {
    const r = route();
    r.departedAt = at(8);
    r.stops[0].arrivedAt = at(8, 15);
    expect(() => handle(r, "pick", 1, null, "driver", ctxAt(at(8, 20)))).toThrow(/하차 중/);
  });
  it("남은 곳 순서를 통째로 (출발 전 순서 정하기 · ▲▼ · 원래 순서로)", () => {
    const r = route();
    const c = ctxAt(at(7, 50));
    reorderRest(r, [2, 3, 1], c);
    expect(seqs(r)).toEqual([2, 3, 1]);
    expect(c.fx.alerts).toHaveLength(0);
    reorderRest(r, r.plannedOrder ?? [1, 2, 3], ctxAt(at(7, 51)));
    expect(seqs(r)).toEqual([1, 2, 3]);
  });
  it("출발 전에 바꾼 순서는 [출발] 때 한 번만 사무실에 알린다 (약속 놓칠 곳도 같이)", () => {
    const r = { ...route(), plannedOrder: [1, 2, 3] };
    r.stops[0].window = { from: null, to: 8 * 60 + 40 };
    reorderRest(r, [2, 3, 1], ctxAt(at(7, 50)));
    reorderRest(r, [3, 2, 1], ctxAt(at(7, 51)));
    const c = ctxAt(at(8));
    handle(r, "depart", null, null, "driver", c);
    const sent = c.fx.alerts.filter((a) => a.text.includes("배차가 수정됐습니다"));
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("출발 전 순서 바꿈: A-3단지 → A-2단지 → A-1단지");
    expect(sent[0].text).toContain("A-1단지 (약속 ~08:40)");
    expect(sent[0].level).toBe("warn");
  });
  it("원래 순서 그대로 출발하면 알리지 않고, 출발 뒤에 바꾸면 바로 알린다", () => {
    const r = { ...route(), plannedOrder: [1, 2, 3] };
    const c = ctxAt(at(8));
    handle(r, "depart", null, null, "driver", c);
    expect(c.fx.alerts.some((a) => a.text.includes("배차가 수정됐습니다"))).toBe(false);
    const c2 = ctxAt(at(8, 5));
    reorderRest(r, [2, 1, 3], c2);
    expect(c2.fx.alerts.at(-1)?.text).toContain("배차가 수정됐습니다 (순서 바꿈: A-2단지 → A-1단지 → A-3단지)");
  });
  it("순서를 바꾸면 약속에 늦는 곳이 생기는지 다시 계산해서 안다 (늘어나면 화면이 막는다)", () => {
    const r = route();
    // A-1 약속 ~08:40: 원래 순서면 08:15 도착, 맨 뒤로 보내면 늦음
    r.stops[0].window = { from: null, to: 8 * 60 + 40 };
    expect(promiseLateSeqs(r, at(7, 50), {})).toEqual([]);
    reorderRest(r, [2, 3, 1], ctxAt(at(7, 50)));
    expect(promiseLateSeqs(r, at(7, 50), {})).toEqual([1]);
  });
  it("배송 중: 끝난 곳 · 하차 중인 곳은 앞에 두고 나머지만", () => {
    const r = route();
    r.stops.push(stop(4, "A-4단지", "지상", 9));
    r.departedAt = at(8);
    r.stops[0].doneAt = at(8, 40);
    r.stops[1].arrivedAt = at(8, 55);
    reorderRest(r, [4, 3], ctxAt(at(9)));
    expect(seqs(r)).toEqual([1, 2, 4, 3]);
    expect(() => reorderRest(r, [2, 4, 3], ctxAt(at(9)))).toThrow(/새로고침/);
  });
  it("바뀐 구간만 운전 시간을 다시 어림, 마지막 곳이 바뀌면 창고 복귀도", () => {
    const r = route();
    const before = seqs(r);
    handle(r, "pick", 3, null, "driver", ctxAt(at(7, 50)));
    const asked: string[] = [];
    relegs(r, before, (from, to) => {
      asked.push(`${from ?? "창고"}→${to ?? "창고"}`);
      return { min: 7, km: 3 };
    });
    // 3: 창고→3 (전엔 2→3), 1: 3→1 (전엔 창고→1), 2: 1→2 그대로, 마지막 3→2 로 바뀜 → 2→창고
    expect(asked).toEqual(["창고→3", "3→1", "2→창고"]);
    expect(r.stops.find((s) => s.seq === 2)!.driveMin).toBe(12);
    expect(r.stops.find((s) => s.seq === 3)!.driveSrc).toBe("어림 (순서 바뀜)");
    expect(r.backDriveMin).toBe(7);
  });
});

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
    expect(c.fx.messages[0].text).toBe("[회사] 오늘 A-1단지 제설제 배송 차량이 출발했습니다. 도착 예정은 약 08:20입니다. 문의 1588-0000");

    c = ctxAt(at(8, 6), samples);
    handle(r, "nav", 1, null, "driver", c);
    // [TMAP 안내]: 어디서 어디로 가는지 (사무실 [출발] 뒤라 '이동')
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · 창고 → A-1단지 이동 (08:20 도착 예정)"]);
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
    // 완료 문자는 안 보냄 (2026-12-11)
    expect(c.fx.messages).toEqual([]);

    // 마지막 곳
    c = ctxAt(at(9, 12), samples);
    handle(r, "arrive", 2, null, "driver", c);
    c = ctxAt(at(9, 40), samples);
    handle(r, "done", 2, null, "driver", c);
    c = ctxAt(at(9, 50), samples);
    handle(r, "arrive", 3, null, "driver", c);
    c = ctxAt(at(10, 10), samples);
    handle(r, "done", 3, null, "driver", c);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · A-3단지 출발 → 이 운행 마지막 곳"]);
    expect(computeRoute(r, c.now, samples).allDone).toBe(true);
  });

  it("도착 후 출발 버튼이 늦으면 경고", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    handle(r, "arrive", 1, null, "driver", ctxAt(at(8, 15)));
    tick(r, ctxAt(at(8, 16))); // 30분 전 문자 등은 여기서 끝냄
    const c = ctxAt(at(9, 6)); // 도착 + 하차 35분 + 15분 = 09:05 지남
    tick(r, c);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · A-1단지 출발 버튼 없음 (도착 후 51분)"]);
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
    expect(c.fx.messages.map((m) => m.to)).toEqual(["01000000000", null, null]); // 010 휴대폰만, 숫자만
  });

  it("출발 버튼 없이 안내를 누르면 그 시각이 출발", () => {
    const r = route();
    const c = ctxAt(at(8, 10));
    handle(r, "nav", 1, null, "driver", c);
    expect(r.departedAt).toBe(at(8, 10));
    // 어디서 어디로 (A-1 까지 15분 → 08:25)
    expect(c.fx.alerts[0].text).toBe("기사A 출발 · 창고 → A-1단지 (08:25 도착 예정)");
    expect(c.fx.alerts.filter((a) => a.text.includes("이동"))).toHaveLength(0);
  });

  it("다른 곳 [TMAP 안내]는 '앞 곳 → 이 곳 이동', [출발 · 다음 곳 안내]는 이동 알림을 겹쳐 보내지 않는다", () => {
    const r = route();
    handle(r, "nav", 1, null, "driver", ctxAt(at(8)));
    handle(r, "arrive", 1, null, "driver", ctxAt(at(8, 15)));
    handle(r, "done", 1, null, "driver", ctxAt(at(8, 50)));
    const c = ctxAt(at(8, 51));
    handle(r, "nav", 2, null, "driver", c);
    expect(c.fx.alerts.at(-1)?.text).toMatch(/^기사A · A-1단지 → A-2단지 이동 \(\d\d:\d\d 도착 예정\)$/);
    const c2 = ctxAt(at(9, 40));
    handle(r, "done", 2, null, "driver", c2);
    handle(r, "nav", 3, "leave", "driver", c2);
    expect(c2.fx.alerts.filter((a) => a.text.includes("이동"))).toHaveLength(0);
  });

  it("안내 없이 바로 도착을 누르면 그때를 출발로 치지 않고 거꾸로 어림 (아파트 출발 안내 없음)", () => {
    const r = route();
    r.stops[0].mobile = "010-0000-0000";
    const c = ctxAt(at(8, 30));
    handle(r, "arrive", 1, null, "driver", c);
    // A-1 까지 운전 15분 → 08:15 출발로 어림
    expect(r.departedAt).toBe(at(8, 15));
    expect(c.fx.messages.some((m) => m.kind === "depart")).toBe(false);
    expect(c.fx.alerts[0].text).toContain("출발 버튼 없음");
    expect(c.fx.alerts[0].text).toContain("출발 추정 08:15");
  });
});

describe("자동 완료", () => {
  it("다음 곳 안내를 누르면 앞 곳은 자동 완료 + ⚠, 완료 문자 없음, 학습 안 함", () => {
    const r = route();
    const samples: Record<string, number[]> = {};
    handle(r, "depart", null, null, "driver", ctxAt(at(8), samples));
    handle(r, "arrive", 1, null, "driver", ctxAt(at(8, 15), samples));
    const c = ctxAt(at(9, 1), samples);
    handle(r, "nav", 2, null, "driver", c);
    expect(r.stops[0].doneAuto).toBe(true);
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · A-1단지 자동 완료 (버튼 없이 다음 배송지 안내 시작)", "기사A · A-1단지 → A-2단지 이동 (09:13 도착 예정)"]);
    expect(c.fx.messages.filter((m) => m.kind === "done")).toEqual([]);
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
    expect(c.fx.alerts.map((a) => a.text)).toEqual(["기사A · A-1단지 도착 버튼 없음 (예정 08:15, 16분 지남)"]);
    c = ctxAt(at(8, 40));
    tick(r, c);
    expect(c.fx.alerts).toEqual([]);
  });

  it("다음 차례 문자: [TMAP 안내]로 가는 첫 곳은 출발 문자 대신, TMAP 시각으로 1번", () => {
    const r = route();
    let c = ctxAt(at(8));
    handle(r, "nav", 1, null, "driver", c);
    // 첫 곳(A-1)은 출발 문자를 안 받고, 나머지는 출발 문자
    expect(c.fx.messages.map((m) => [m.seq, m.kind])).toEqual([
      [2, "depart"],
      [3, "depart"],
    ]);
    // TMAP 화물차로 다시 받은 시간(22분)으로 다음 차례 문자
    c = ctxAt(at(8) + 10_000);
    applyLeg(r, 1, { min: 22, km: 9 }, c);
    expect(c.fx.messages.map((m) => m.text)).toEqual(["[회사] 제설제 배송 차량이 지금 A-1단지로 출발했습니다. 약 22분 뒤(08:22경) 도착합니다."]);
    // 다시 받아도 1번만
    c = ctxAt(at(8, 1));
    applyLeg(r, 1, { min: 25, km: 9 }, c);
    expect(c.fx.messages.filter((m) => m.kind === "soon")).toEqual([]);
  });

  it("다음 차례 문자를 못 보냈으면 앞 곳을 떠나고 2분 뒤 시간 흐름(tick)에서 배차 때 시간으로", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    let c = ctxAt(at(8, 1));
    tick(r, c);
    expect(c.fx.messages).toEqual([]);
    c = ctxAt(at(8, 2));
    tick(r, c);
    expect(c.fx.messages.map((m) => m.text)).toEqual(["[회사] 제설제 배송 차량이 지금 A-1단지로 출발했습니다. 약 13분 뒤(08:15경) 도착합니다."]);
    c = ctxAt(at(8, 3));
    tick(r, c);
    expect(c.fx.messages).toEqual([]);
  });

  it("지연 안내: 알려 준 시각보다 30분 넘게 늦어지면 그 곳에 1번 (사과 문구 · 새 도착 예정)", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    const told2 = r.stops[1].told!;
    expect(told2).not.toBeNull();
    // 첫 구간이 TMAP 로 60분 (배차 때 15분) → 뒤 곳들이 45분 늦어짐
    let c = ctxAt(at(8) + 10_000);
    applyLeg(r, 1, { min: 60, km: 9 }, c);
    expect(c.fx.messages.map((m) => [m.seq, m.kind])).toEqual([
      [1, "soon"],
      [2, "late"],
      [3, "late"],
    ]);
    const late2 = c.fx.messages.find((m) => m.seq === 2)!;
    expect(late2.text).toBe(
      `[회사] 고객님, 정말 죄송합니다. 교통 사정으로 A-2단지 제설제 도착이 늦어지고 있습니다. 새 도착 예정은 약 ${hhmm(told2 + 45 * 60000)}입니다. 기다리시게 해 드려 진심으로 죄송합니다. 문의 1588-0000`,
    );
    // 알려 준 시각이 새 시각으로 바뀌고, 더 늦어져도 다시 안 보냄
    expect(r.stops[1].told).toBe(told2 + 45 * 60000);
    c = ctxAt(at(9, 30));
    tick(r, c);
    expect(c.fx.messages.filter((m) => m.kind === "late")).toEqual([]);
  });

  it("지연 안내: 기준(분) 안이면 안 보내고, 회사가 기준을 줄이면 보냄", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    let c = ctxAt(at(8) + 10_000);
    applyLeg(r, 1, { min: 40, km: 9 }, c); // 25분 늦음
    expect(c.fx.messages.filter((m) => m.kind === "late")).toEqual([]);
    c = { ...ctxAt(at(8, 1)), lateMsgMin: 20 };
    tick(r, c);
    expect(c.fx.messages.filter((m) => m.kind === "late").map((m) => m.seq)).toEqual([2, 3]);
  });

  it("지연 안내: 알려 줄 때 약속 시간 안이었는데 이제 넘길 것 같으면 기준 안이어도 보냄", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    const told2 = r.stops[1].told!;
    const toldMin = new Date(told2 + 9 * 3600_000).getUTCHours() * 60 + new Date(told2 + 9 * 3600_000).getUTCMinutes();
    r.stops[1].window = { from: null, to: toldMin + 5 };
    const c = ctxAt(at(8) + 10_000);
    applyLeg(r, 1, { min: 25, km: 9 }, c); // 10분 늦음 → 약속 넘김
    expect(c.fx.messages.filter((m) => m.kind === "late").map((m) => m.seq)).toEqual([2]);
  });

  it("지연 안내: 이미 도착한 곳 · 아직 아무것도 안 알려 준 곳은 안 보냄", () => {
    const r = route();
    handle(r, "depart", null, null, "driver", ctxAt(at(8)));
    r.stops[1].told = null;
    r.stops[2].arrivedAt = at(8, 5);
    const c = ctxAt(at(8) + 10_000);
    applyLeg(r, 1, { min: 60, km: 9 }, c);
    expect(c.fx.messages.filter((m) => m.kind === "late")).toEqual([]);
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
    expect(c.fx.alerts.every((a) => a.level === "info")).toBe(true);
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
    expect(c.fx.alerts[0]).toEqual({ at: at(10, 52), level: "warn", text: "기사A · A-3단지 못 내림 (관리소 부재)" });
    expect(r.departedAt).toBeNull();
  });
  it("전날 안내와 받침", () => {
    expect(customerText("dayBefore", { apt: "A-1단지" }, 1, null, { name: "회사", tel: "1588-0000" })).toBe(
      "[회사] 내일 A-1단지에 제설제 배송 예정입니다. 하차 장소 확인 부탁드립니다. 문의 1588-0000",
    );
    // 대표번호가 없으면 '문의'를 뺀다
    expect(customerText("depart", { apt: "B마을" }, 2, at(9), { name: "회사", tel: "" })).toBe("[회사] 오늘 B마을 제설제 배송 차량이 출발했습니다. 도착 예정은 약 09:00입니다.");
    // 받침: 로 / 으로
    expect(customerText("soon", { apt: "세종시청" }, 1, at(9), { name: "회사", tel: "" }, at(8, 50))).toContain("지금 세종시청으로 출발했습니다. 약 10분 뒤(09:00경)");
    expect(customerText("soon", { apt: "C-7" }, 1, at(9), { name: "회사", tel: "" }, at(8, 50))).toContain("지금 C-7로 출발");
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
