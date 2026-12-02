// 강설 판단 엔진 테스트. 실행: node --test lib/weather/
// 새 테스트 라이브러리 없이 Node 내장 테스트(node:test)로 돌린다. Node 22.18 이상 필요(.ts 직접 읽기).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  alertDrafts,
  cellLevel,
  latestVilageBase,
  midToHalfDays,
  prevVilageBase,
  regionInfo,
  snoText,
  snowWarnings,
  vilageToHalfDays,
} from "./engine.ts";

const RULES = { pop1: 60, pop2: 70 };
const DAY0 = "20261201";
/** 한 시간짜리 단기예보 항목 3개(POP·PTY·SNO) */
const hour = (date, time, pop, pty, sno = "적설없음") => [
  { category: "POP", fcstDate: date, fcstTime: time, fcstValue: String(pop) },
  { category: "PTY", fcstDate: date, fcstTime: time, fcstValue: String(pty) },
  { category: "SNO", fcstDate: date, fcstTime: time, fcstValue: sno },
];
const kstDate = (s) => new Date(s + "+09:00");

test("1. 눈(PTY=3) 70% → 발송 준비(2)", () => {
  const cells = vilageToHalfDays([...hour("20261201", "1500", 70, 3, "1.0cm")], DAY0);
  assert.equal(cells[1].p, 70);
  assert.equal(cellLevel(cells[1], RULES), 2);
  const inf = regionInfo(cells, 6, RULES);
  assert.equal(inf.max, 2);
  assert.ok(inf.ev);
  assert.equal(inf.ev.start, 1);
});

test("2. 눈 60~69% → 내부 알림(1)만, 발송 구간 없음 (T2)", () => {
  const cells = vilageToHalfDays(hour("20261201", "0900", 65, 3), DAY0);
  const inf = regionInfo(cells, 6, RULES);
  assert.equal(inf.max, 1);
  assert.equal(inf.ev, null);
});

test("3. 비(PTY=1) 90%는 알림 없음 (T3)", () => {
  const cells = vilageToHalfDays(hour("20261201", "0900", 90, 1), DAY0);
  assert.equal(cells[0].pAll, 90);
  assert.equal(cells[0].p, 0);
  assert.equal(regionInfo(cells, 6, RULES).max, 0);
});

test("4. 비/눈(PTY=2)과 중기 '흐리고 비/눈'은 알림 없음 (T14, B안)", () => {
  const v = vilageToHalfDays(hour("20261201", "0900", 95, 2), DAY0);
  assert.equal(regionInfo(v, 6, RULES).max, 0);
  const m = midToHalfDays({ rnSt5Am: 80, wf5Am: "흐리고 비/눈", rnSt5Pm: 80, wf5Pm: "구름많고 눈" }, "202612011800", DAY0);
  assert.equal(m[10].p, 0, "비/눈 문구는 강설 아님");
  assert.equal(m[11].p, 80, "'구름많고 눈'은 강설");
  assert.equal(m[11].src, "mid");
});

test("5. 신적설 글자를 바꾸지 않고 그대로 둔다 (T3-4)", () => {
  assert.equal(snoText("0.5cm 미만"), "0.5cm 미만");
  assert.equal(snoText("5.0cm 이상"), "5.0cm 이상");
  assert.equal(snoText("2.3cm"), "2.3cm");
  assert.equal(snoText("적설없음"), null);
  assert.equal(snoText("1"), "보통 눈(시간당 1cm 미만)", "연장 예보일 정성 코드");
  const cells = vilageToHalfDays([...hour("20261201", "0900", 80, 3, "0.5cm 미만"), ...hour("20261201", "1000", 80, 3, "5.0cm 이상")], DAY0);
  assert.equal(cells[0].sno, "5.0cm 이상");
});

const pwn = (o) => ({ areaCode: "L1040800", areaName: "충주", warnVar: 8, warnStress: 0, command: 1, tmFc: "202612010600", cancel: 0, ...o });

test("6. 대설 특보만 남기고 한파·취소·해상 특보는 버린다 (T3-1)", () => {
  const w = snowWarnings([
    pwn({}),
    pwn({ areaCode: "L1020000", warnVar: 3 }), // 한파
    pwn({ areaCode: "L1030200", cancel: 1 }), // 취소된 특보
    pwn({ areaCode: "S1322200" }), // 해상
  ]);
  assert.equal(w.length, 1);
  assert.equal(w[0].areaCode, "L1040800");
  assert.equal(w[0].level, "watch");
  assert.equal(w[0].status, "on");
});

test("7. 대설주의보 지역은 강수확률 50%여도 단계 3, 발송 구간 생김 (T3-2)", () => {
  const cells = vilageToHalfDays(hour("20261201", "1500", 50, 3, "2.0cm"), DAY0);
  const [warn] = snowWarnings([pwn({})]);
  const inf = regionInfo(cells, 6, RULES, warn);
  assert.equal(inf.max, 3);
  assert.ok(inf.ev);
  assert.equal(inf.ev.warn.issuedAt, "202612010600");
  assert.equal(inf.ev.start, 1);
});

test("8. 대설 특보 해제는 off 상태로 남고 단계는 올리지 않음, 해제 알림 생성 (T3-3)", () => {
  const w = snowWarnings([pwn({}), pwn({ command: 2, tmFc: "202612011200", endTime: "202612011200" })]);
  assert.equal(w[0].status, "off");
  const cells = vilageToHalfDays([], DAY0);
  assert.equal(regionInfo(cells, 6, RULES, w[0]).max, 0);
  const a = alertDrafts([{ key: "chungbuk", cells, warn: w[0] }], RULES, "202612011100", kstDate("2026-12-01T13:00:00"));
  assert.deepEqual(a, [{ source: "wrn", regionKey: "chungbuk", level: "off", issuedAt: "202612011200" }]);
});

test("9. 알림 키는 발표 시각이 바뀌면 달라지고, 적설량은 키에 없다 (T4)", () => {
  const c1 = vilageToHalfDays(hour("20261201", "0900", 75, 3, "1.0cm"), DAY0);
  const c2 = vilageToHalfDays(hour("20261201", "0900", 75, 3, "5.0cm 이상"), DAY0);
  const now = kstDate("2026-12-01T08:30:00");
  const a1 = alertDrafts([{ key: "seoul", cells: c1, warn: null }], RULES, "202612010800", now);
  const a2 = alertDrafts([{ key: "seoul", cells: c2, warn: null }], RULES, "202612010800", now);
  const a3 = alertDrafts([{ key: "seoul", cells: c1, warn: null }], RULES, "202612011100", now);
  assert.deepEqual(a1, a2, "적설량만 바뀌면 같은 알림");
  assert.notDeepEqual(a1, a3, "발표 시각이 바뀌면 새 알림");
});

test("10. 발표 시각: 10분 뒤부터, 응답이 비면 한 단계 전", () => {
  assert.equal(latestVilageBase(kstDate("2026-12-01T08:09:00")), "202612010500");
  assert.equal(latestVilageBase(kstDate("2026-12-01T08:10:00")), "202612010800");
  assert.equal(latestVilageBase(kstDate("2026-12-01T01:00:00")), "202611302300");
  assert.equal(prevVilageBase("202612010200"), "202611302300");
});

test("11. 기준을 바꾸면 단계도 바뀐다 (설정 60·70)", () => {
  const cells = vilageToHalfDays(hour("20261201", "0900", 65, 3), DAY0);
  assert.equal(regionInfo(cells, 6, { pop1: 50, pop2: 65 }).max, 2);
});
