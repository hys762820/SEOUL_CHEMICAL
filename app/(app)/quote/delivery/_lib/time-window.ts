// 배송지별 약속 시간대. 담당자가 아파트에 전화해서 "몇 시에 오세요"를 정한 것.
//
// 어디서 오나 (앞에 있는 것이 우선)
// 1. 담당자가 화면에서 직접 정한 시간대 (이 브라우저에 견적번호 → 시간대로 저장)
// 2. 엑셀의 시간 칸 (배송시간, 도착시간, 약속시간 등)
// 3. 엑셀 특이사항·비고 메모에서 읽은 시간 ("오후 2시", "늦어도 15시까지 도착")
//
// 시간대는 분(0시 = 0)으로 다룬다. from 보다 일찍 도착하면 기다리고, to 보다 늦으면 '약속 늦음'으로 표시한다.
// "14시"처럼 한 시각만 정했으면 앞뒤 30분(13:30~14:30)을 약속 시간대로 본다.
// "2시쯤", "10시경", "3시 정도"처럼 대충 적었으면 앞뒤 1시간으로 넓게 본다.
// 회사 접수내역에는 시간 칸이 없고 비고·특이사항에 대충 적혀 있어, 메모에서 읽은 값은 '메모'로 표시하고 담당자가 고친다.

import type { Stop } from "./types";

export type TimeWindow = {
  /** 이 시각부터 받을 수 있다 (분). null 이면 제한 없음 */
  from: number | null;
  /** 이 시각까지 도착해야 한다 (분). null 이면 제한 없음 */
  to: number | null;
  /** 딱 그 시간 (from~to 가운데 시각, 앞뒤 여유 포함). 화면 표시만 다르다 */
  exact?: boolean;
};

/** sheet: 엑셀 시간 칸, note: 엑셀 메모에서 읽음, manual: 담당자가 직접 */
export type WindowSource = "sheet" | "note" | "manual";

export const WINDOW_SOURCE_LABEL: Record<WindowSource, string> = { sheet: "엑셀", note: "메모", manual: "직접" };

/** 한 시각만 정했을 때 앞뒤로 보는 여유(분) */
export const APPOINTMENT_SLACK = 30;
/** "쯤·경·정도"로 대충 적었을 때 앞뒤 여유(분) */
export const ROUGH_SLACK = 60;
const NOON = 12 * 60;

export const isFree = (w: TimeWindow | null | undefined) => !w || (w.from == null && w.to == null);

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function windowLabel(w: TimeWindow | null | undefined): string {
  if (isFree(w)) return "시간 무관";
  const { from, to } = w!;
  if (from == null && to === NOON) return "오전 (~12:00)";
  if (from === NOON && to == null) return "오후 (12:00~)";
  if (from == null) return `~${hhmm(to!)}`;
  if (to == null) return `${hhmm(from)}~`;
  return `${hhmm(from)}~${hhmm(to)}`;
}

// "오후 2시", "14시 30분", "14:30", "10시반". "1시간"(지게차 1시간 등)은 시각이 아니다.
const TIME = /(오전|오후|AM|PM|am|pm)?\s*(\d{1,2})\s*(?::\s*(\d{2})|시(?!간)\s*(?:(\d{1,2})\s*분|(반))?)/g;

type Token = { min: number; index: number; end: number };

function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(TIME)) {
    let h = Number(m[2]);
    const mm = m[3] != null ? Number(m[3]) : m[4] != null ? Number(m[4]) : m[5] ? 30 : 0;
    if (h > 24 || mm > 59) continue;
    const ampm = m[1]?.toLowerCase();
    if ((ampm === "오후" || ampm === "pm") && h < 12) h += 12;
    // 오전·오후 없이 1~6시라고 쓰면 배송 시간대(아침 7시 ~ 저녁 6시)로 보아 오후로 읽는다.
    else if (!ampm && h >= 1 && h <= 6) h += 12;
    // 날짜 "11/24 10시"의 "24"를 시각으로 읽지 않게, 앞이 '/' 또는 '.' 인 숫자는 건너뛴다.
    const start = m.index ?? 0;
    const lead = text.slice(Math.max(0, start - 1), start + (m[0].length - m[0].trimStart().length));
    if (/[/.]\s*$/.test(lead)) continue;
    out.push({ min: h * 60 + mm, index: start, end: start + m[0].length });
  }
  return out;
}

/** 시간 칸이나 메모 글 하나에서 시간대를 읽는다. 못 읽으면 null */
export function parseTimeText(raw: string): TimeWindow | null {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return null;
  const ts = tokens(text);
  if (ts.length >= 2) {
    const between = text.slice(ts[0].end, ts[1].index);
    if (/^\s*(?:~|-|–|부터|에서)\s*$/.test(between)) {
      const [a, b] = [ts[0].min, ts[1].min];
      return a <= b ? { from: a, to: b } : { from: b, to: a };
    }
  }
  if (ts.length >= 1) {
    const t = ts[0];
    const after = text.slice(t.end, t.end + 8);
    const before = text.slice(Math.max(0, t.index - 6), t.index);
    if (/^\s*(?:까지|이전|전(?!화)|안에|내)/.test(after) || /늦어도\s*$/.test(before)) return { from: null, to: t.min };
    if (/^\s*(?:이후|부터|넘어서|후|~\s*$)/.test(after)) return { from: t.min, to: null };
    const slack = /^\s*(?:쯤|경|정도|전후|무렵)/.test(after) || /(?:대략|약)\s*$/.test(before) ? ROUGH_SLACK : APPOINTMENT_SLACK;
    return { from: Math.max(0, t.min - slack), to: t.min + slack };
  }
  // 시각 없이 오전·오후만
  const am = /오전/.test(text);
  const pm = /오후/.test(text);
  if (am && !pm) return { from: null, to: NOON };
  if (pm && !am) return { from: NOON, to: null };
  return null;
}

// 메모에서 읽을 때는 시간과 상관없는 글(결제, 입금 등)은 건너뛴다.
const NOT_DELIVERY_TIME = /(입금|결제|결재|계산서|통화|연락|전화)/;

/** 특이사항·비고 메모에서 약속 시간을 찾는다. 처음 읽히는 것 하나만 쓴다. */
export function windowFromNotes(notes: string[]): TimeWindow | null {
  for (const n of notes) {
    if (NOT_DELIVERY_TIME.test(n) && !/(배송|도착|하차|납품)/.test(n)) continue;
    const w = parseTimeText(n);
    if (w) return w;
  }
  return null;
}

/** 도착 시각이 시간대보다 얼마나 늦었는지(분). 안 늦었으면 0 */
export function lateBy(arrive: number, w: TimeWindow | null | undefined): number {
  return w?.to != null && arrive > w.to ? arrive - w.to : 0;
}

// ---- 담당자가 직접 정한 시간대 저장 (이 브라우저, 견적번호 → 시간대) ----
// 아파트명·주소는 저장하지 않는다. 시간대를 "무관"으로 정하면 { from: null, to: null } 로 저장해 엑셀 값을 덮는다.

const STORAGE_KEY = "seoul-chemical:delivery-time-windows:v1";
export type SavedWindows = Record<string, TimeWindow>;

export function loadWindows(): SavedWindows {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedWindows) : {};
  } catch {
    return {};
  }
}

export function saveWindows(w: SavedWindows): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(w));
  } catch {
    // 저장이 막혀 있으면 이번 화면에서만 유지된다.
  }
}

const keysOf = (s: Stop) => s.orders.map((o) => o.quoteNo || `row-${o.row}`);

/** 저장된 직접 시간대를 배송지에 입힌다. 없으면 엑셀·메모 값 */
export function withWindow(s: Stop, saved: SavedWindows): Stop {
  const k = keysOf(s).find((x) => saved[x]);
  if (k) return { ...s, timeWindow: saved[k], windowSource: "manual" };
  return { ...s, timeWindow: s.sheetWindow, windowSource: s.sheetWindow ? s.sheetWindowSource : null };
}

/** 배송지의 직접 시간대를 바꾼다. w 가 null 이면 직접 값을 지우고 엑셀·메모 값으로 돌아간다. */
export function setSavedWindow(saved: SavedWindows, s: Stop, w: TimeWindow | null): SavedWindows {
  const next = { ...saved };
  for (const k of keysOf(s)) {
    if (w) next[k] = w;
    else delete next[k];
  }
  return next;
}

/**
 * 직접 적은 시각 → 분. "9", "09", "930", "9:30", "14:00", "9시", "9시 30분" 모두 된다 (24시간제, 오전·오후 고르지 않음).
 * 빈 칸은 null(정하지 않음), 알아볼 수 없으면 undefined.
 */
export function parseClock(raw: string): number | null | undefined {
  const t = raw.replace(/\s+/g, "");
  if (!t) return null;
  const m = /^(\d{1,2})(?::|시)?(\d{2})?분?$/.exec(t);
  if (!m) return undefined;
  const h = Number(m[1]);
  const mm = m[2] ? Number(m[2]) : 0;
  if (h > 24 || mm > 59 || (h === 24 && mm > 0)) return undefined;
  return h * 60 + mm;
}

export type Half = "am" | "pm";
export const halfOf = (m: number): Half => (m >= 12 * 60 ? "pm" : "am");

/** 12시간제 칸에 보일 글자: 14:30 → "2:30", 9:00 → "9:00" */
export const clock12 = (m: number) => {
  const h = Math.floor(m / 60) % 12 || 12;
  return `${h}:${String(m % 60).padStart(2, "0")}`;
};

/** 버튼 글자: "오전 9시", "오후 2시 30분", "낮 12시" */
export function koClock(m: number): string {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const tail = mm ? ` ${mm}분` : "";
  if (h === 12) return `낮 12시${tail}`;
  return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${tail}`;
}

/** "약속 오전 9시~12시", "오후 2시~4시", "오후 2시 이후", "오전 11시까지" (같은 오전·오후면 뒤는 생략) */
export function koWindowLabel(w: TimeWindow | null | undefined): string {
  if (isFree(w)) return "시간 무관";
  const { from, to } = w!;
  if (from == null) return `${koClock(to!)}까지`;
  if (to == null) return `${koClock(from)} 이후`;
  const sameHalf = halfOf(from) === halfOf(to) || Math.floor(to / 60) === 12;
  const toText = sameHalf ? koClock(to).replace(/^(오전|오후|낮) /, "") : koClock(to);
  return `${koClock(from)}~${toText}`;
}

/**
 * 오전·오후 칸 옆에 적은 시각 → 분 (24시간). 1~12 를 적는다.
 * 오전·오후를 적지 않으면 배송 시간대(6~20시)에 맞춰 1~5 는 오후, 6~11 은 오전, 12 는 낮 12시로 먼저 본다.
 * after(부터 시각)를 주면, 그보다 이르게 읽힌 '까지'는 12시간 뒤로 본다 (부터 오후 2시, 까지 6 → 18:00).
 * "오후 2시", "2시 반", "230", "14:00"(24시간제)도 된다. 빈 칸은 null, 알아볼 수 없으면 undefined.
 */
export function parseHalfClock(raw: string, after?: number | null): number | null | undefined {
  let t = raw.replace(/\s+/g, "");
  if (!t) return null;
  let said: Half | null = null;
  const pre = /^(오전|오후|am|pm|AM|PM)/.exec(t);
  if (pre) {
    said = /오후|pm/i.test(pre[1]) ? "pm" : "am";
    t = t.slice(pre[1].length);
  }
  t = t.replace(/시반$/, "시30분").replace(/반$/, "30");
  const base = parseClock(t);
  if (base == null) return base;
  const h = Math.floor(base / 60);
  let m = base;
  if (h >= 13 || h === 0) return said ? undefined : base;
  if (h !== 12) {
    const half: Half = said ?? (h <= 5 ? "pm" : "am");
    if (half === "pm") m += 12 * 60;
  }
  if (!said && after != null && m < after && m + 12 * 60 <= 24 * 60) m += 12 * 60;
  return m;
}

/**
 * [직접 적기] 한 칸: "925~1130", "9:25-11:30", "2시~4시 반", "925"(부터만), "~11"(까지만).
 * 각 시각은 parseHalfClock 규칙(1~5 오후, 6~11 오전). 빈 칸은 null, 알아볼 수 없으면 undefined.
 */
export function parseRangeText(raw: string): TimeWindow | null | undefined {
  const t = raw.trim();
  if (!t) return null;
  const parts = t.split(/\s*[~\-–]\s*/);
  if (parts.length > 2) return undefined;
  const from = parseHalfClock(parts[0] ?? "");
  if (from === undefined) return undefined;
  if (parts.length === 1) return from == null ? null : { from, to: null };
  const to = parseHalfClock(parts[1] ?? "", from);
  if (to === undefined || (from == null && to == null)) return undefined;
  if (from != null && to != null && to <= from) return undefined;
  return { from, to };
}

/** "딱 그 시간": 앞뒤 여유(APPOINTMENT_SLACK)를 둔 창으로 저장한다. 13:00 → 12:30~13:30 */
export const exactWindow = (at: number): TimeWindow => ({ from: at - APPOINTMENT_SLACK, to: at + APPOINTMENT_SLACK, exact: true });
/** '딱 그 시간'이면 그 시각 (13:00), 아니면 null */
export function exactAt(w: TimeWindow | null | undefined): number | null {
  if (!w?.exact || w.from == null || w.to == null) return null;
  return Math.round((w.from + w.to) / 2);
}

/** 버튼·표시용 24시간 글자: "09:30 ~ 14:30", "09:30 ~", "~ 11:30", "13:00 딱 (±30분)" */
export function windowText(w: TimeWindow | null | undefined): string {
  if (isFree(w)) return "시간 무관";
  const at = exactAt(w);
  if (at != null) return `${hhmm(at)} 딱 (±${APPOINTMENT_SLACK}분)`;
  const { from, to } = w!;
  return `${from == null ? "" : hhmm(from)} ~ ${to == null ? "" : hhmm(to)}`.trim();
}

/**
 * 직접 적기: 오전·오후를 누르고 숫자만 적는다. "9" → 9:00, "930" → 9:30, "1130" → 11:30, "12" → 12:00.
 * 13 이상은 24시간으로 본다(오전·오후 무시). 빈 칸은 null, 알아볼 수 없으면 undefined.
 */
export function parseDigitsClock(raw: string, half: Half): number | null | undefined {
  const d = raw.replace(/\D/g, "");
  if (!d) return null;
  if (d.length > 4) return undefined;
  const h = Number(d.length <= 2 ? d : d.slice(0, d.length - 2));
  const m = d.length <= 2 ? 0 : Number(d.slice(-2));
  if (m > 59 || h > 24 || (h === 24 && m > 0)) return undefined;
  if (h >= 13 || h === 0) return h * 60 + m;
  if (half === "pm" && h < 12) return (h + 12) * 60 + m;
  if (half === "am" && h === 12) return m; // 오전 12시 = 자정 (드묾)
  return h * 60 + m;
}
