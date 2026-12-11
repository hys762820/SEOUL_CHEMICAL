// 특이사항·비고 메모에서 배송 조건을 읽어, 고른 배송일과 맞는지 본다.
// 메모는 사람이 자유롭게 쓴 글이라 다 읽지는 못한다. 읽은 것은 참고 표시이고 최종 선택은 담당자가 한다.
//
// 읽는 것
// - 요일 제외: "매주 수요일 제외", "토요일 불가"
// - 날짜: "11월18일 (배송요청일)", "11/24(화요일)", "11월3일,4일 배송요청", "11/5(목)or 11/6"
// - 기한: "11월 26일 전에 배송"
// - 기간: "11월 셋째주", "11월초", "11월 중순", "11월말"
//
// 날짜는 배송 관련 말(배송, 납품, 발송, 도착, 희망, 요청)이 함께 있는 메모만 읽는다.
// 입금일, 계산서 발행일, 주문일 같은 날짜를 배송일로 잘못 읽지 않기 위해서다.

export type NoteStatus = "none" | "ok" | "differ" | "blocked";

export type NoteCheck = {
  status: NoteStatus;
  /** 화면에 보일 짧은 이유 */
  reason: string;
};

import { formatDate } from "../../../../../lib/shared/date-format";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const DELIVERY_WORDS = /(배송|납품|발송|도착|희망|요청|하차|입고)/;
const NOT_DELIVERY = /(입금|계산서|발행|결제|주문일|결재)/;

type Range = { from: string; to: string; label: string };

type Parsed = {
  blockedWeekdays: number[];
  dates: string[];
  ranges: Range[];
  deadline: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate();

/** 접수일 기준으로 연도를 정한다. 접수월보다 앞선 달이면 다음 해로 본다 (11월 접수, "1월 중" → 다음 해 1월). */
function yearFor(month: number, receivedAt: string): number {
  const [ry, rm] = receivedAt.split("-").map(Number);
  if (!ry) return new Date().getFullYear();
  return month < (rm || 1) - 2 ? ry + 1 : ry;
}

export function parseNotes(notes: string[], receivedAt: string): Parsed {
  const out: Parsed = { blockedWeekdays: [], dates: [], ranges: [], deadline: null };
  for (const note of notes) {
    const text = note.replace(/\s+/g, " ");

    // 요일 제외
    for (const m of text.matchAll(/(?:매주\s*)?([일월화수목금토])요일?\s*(?:은|는)?\s*(?:제외|불가|안\s*됨|안됨|X)/g)) {
      const d = WEEKDAYS.indexOf(m[1]);
      if (d >= 0 && !out.blockedWeekdays.includes(d)) out.blockedWeekdays.push(d);
    }

    // 배송과 관련 없는 메모의 날짜는 읽지 않는다. 날짜·시각만 적힌 짧은 메모("11월 10일 / 오후 2시")는 배송 일정으로 본다.
    const onlyDate = /^[\d\s월일/().~,\-오전후시분요일월화수목금토]+$/.test(text);
    if ((!DELIVERY_WORDS.test(text) && !onlyDate) || (NOT_DELIVERY.test(text) && !DELIVERY_WORDS.test(text))) continue;

    // 기간: 셋째주, 초·중순·말
    const weekWords: Record<string, number> = { 첫: 1, 첫째: 1, 둘째: 2, 셋째: 3, 넷째: 4, 다섯째: 5 };
    for (const m of text.matchAll(/(\d{1,2})\s*월\s*(첫째|첫|둘째|셋째|넷째|다섯째)\s*주/g)) {
      const mo = Number(m[1]);
      const y = yearFor(mo, receivedAt);
      const n = weekWords[m[2]];
      const from = (n - 1) * 7 + 1;
      out.ranges.push({ from: ymd(y, mo, from), to: ymd(y, mo, Math.min(from + 6, lastDay(y, mo))), label: `${mo}월 ${m[2]}주` });
    }
    for (const m of text.matchAll(/(\d{1,2})\s*월\s*(초|중순|중|말)(?!\s*\d)/g)) {
      const mo = Number(m[1]);
      const y = yearFor(mo, receivedAt);
      const [a, b] = m[2] === "초" ? [1, 10] : m[2] === "말" ? [21, lastDay(y, mo)] : [11, 20];
      out.ranges.push({ from: ymd(y, mo, a), to: ymd(y, mo, b), label: `${mo}월 ${m[2]}` });
    }

    // 날짜: "11월18일", "11월3일,4일", "11/24", "11/5(목)or 11/6"
    const found: { mo: number; d: number; index: number }[] = [];
    for (const m of text.matchAll(/(\d{1,2})\s*월\s*(\d{1,2})\s*일?((?:\s*[,~·]\s*\d{1,2}\s*일)*)/g)) {
      const mo = Number(m[1]);
      found.push({ mo, d: Number(m[2]), index: m.index ?? 0 });
      for (const extra of (m[3] ?? "").matchAll(/(\d{1,2})\s*일/g)) found.push({ mo, d: Number(extra[1]), index: m.index ?? 0 });
    }
    for (const m of text.matchAll(/(?<![\d.])(\d{1,2})\/(\d{1,2})(?![\d/])/g)) {
      found.push({ mo: Number(m[1]), d: Number(m[2]), index: m.index ?? 0 });
    }
    for (const f of found) {
      if (f.mo < 1 || f.mo > 12 || f.d < 1 || f.d > 31) continue;
      const date = ymd(yearFor(f.mo, receivedAt), f.mo, f.d);
      const after = text.slice(f.index, f.index + 30);
      if (/전에|전까지|이전|까지/.test(after) && !/전은|전에는/.test(after)) {
        if (!out.deadline || date < out.deadline) out.deadline = date;
      } else if (/전은|전에는/.test(after)) {
        // "5일~6일 전은 배송 불가": 그 날짜 이후만 된다는 뜻이라 날짜 지정으로 다룬다.
        if (!out.dates.includes(date)) out.dates.push(date);
      } else if (!out.dates.includes(date)) {
        out.dates.push(date);
      }
    }
  }
  return out;
}

/** 고른 배송일(YYYY-MM-DD)과 메모를 맞춰 본다. */
export function checkNotes(notes: string[], receivedAt: string, deliveryDate: string): NoteCheck {
  if (!deliveryDate) return { status: "none", reason: "" };
  const p = parseNotes(notes, receivedAt);
  const [y, m, d] = deliveryDate.split("-").map(Number);
  const weekday = new Date(y, m - 1, d).getDay();

  if (p.blockedWeekdays.includes(weekday)) {
    return { status: "blocked", reason: `${WEEKDAYS[weekday]}요일 배송 불가` };
  }
  const short = (s: string) => formatDate(s);
  if (p.dates.length > 0) {
    if (p.dates.includes(deliveryDate)) return { status: "ok", reason: `요청일 ${short(deliveryDate)}` };
    return { status: "differ", reason: `요청일 ${p.dates.map(short).join(", ")}` };
  }
  if (p.ranges.length > 0) {
    const hit = p.ranges.find((r) => deliveryDate >= r.from && deliveryDate <= r.to);
    if (hit) return { status: "ok", reason: hit.label };
    return { status: "differ", reason: `요청 ${p.ranges.map((r) => r.label).join(", ")}` };
  }
  if (p.deadline) {
    if (deliveryDate <= p.deadline) return { status: "ok", reason: `${short(p.deadline)}까지` };
    return { status: "differ", reason: `${short(p.deadline)}까지 요청` };
  }
  if (p.blockedWeekdays.length > 0) {
    return { status: "ok", reason: `${p.blockedWeekdays.map((w) => WEEKDAYS[w]).join("·")}요일 제외` };
  }
  return { status: "none", reason: "" };
}

export function weekdayName(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y) return "";
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}
