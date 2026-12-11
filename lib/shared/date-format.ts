/**
 * 화면에 보이는 날짜·시각 글자를 만드는 공용 함수(UI 통일 3단계, 팀 합의).
 * 모든 메뉴는 화면에 날짜를 보일 때 이 함수만 쓴다. 저장·API·주소·검색 조건·파일 이름·정렬에 쓰는 값에는 쓰지 않는다.
 *
 * - 항상 서울 시간(Asia/Seoul)으로 보인다. 배포 서버는 UTC라서 시간대를 꼭 지정한다.
 * - 받는 값: Date, 숫자(밀리초), ISO 문자열(예: 2026-12-11T06:00:00Z, +09:00), `YYYY-MM-DD`.
 *   · `YYYY-MM-DD`만 있는 글자는 UTC로 읽지 않고 그 날짜 그대로 쓴다(하루 밀림 방지).
 *   · 시간대 표시가 없는 `YYYY-MM-DD HH:MM(:SS)`·`YYYY-MM-DDTHH:MM`은 이미 서울 시각으로 보고 그대로 쓴다.
 * - 값이 없거나 읽을 수 없으면 `-`.
 */

export type DateValue = Date | string | number | null | undefined;

const SEOUL = "Asia/Seoul";
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const NAIVE_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;

type Parts = { y: string; m: string; d: string; time: string | null; weekday: number };

const seoulParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: SEOUL,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});
const WEEKDAY_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** 달력 날짜(연·월·일)의 요일. 시간대와 무관하게 계산한다. */
function weekdayOf(y: string, m: string, d: string): number {
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).getUTCDay();
}

function validDay(y: string, m: string, d: string): boolean {
  const t = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return t.getUTCFullYear() === Number(y) && t.getUTCMonth() === Number(m) - 1 && t.getUTCDate() === Number(d);
}

function toParts(value: DateValue): Parts | null {
  if (value === null || value === undefined || value === "") return null;

  if (typeof value === "string") {
    const s = value.trim();
    const dateOnly = DATE_ONLY.exec(s);
    if (dateOnly) {
      const [, y, m, d] = dateOnly;
      return validDay(y, m, d) ? { y, m, d, time: null, weekday: weekdayOf(y, m, d) } : null;
    }
    const naive = NAIVE_DATE_TIME.exec(s);
    if (naive) {
      const [, y, m, d, hh, mm] = naive;
      if (!validDay(y, m, d) || Number(hh) > 23 || Number(mm) > 59) return null;
      return { y, m, d, time: `${hh}:${mm}`, weekday: weekdayOf(y, m, d) };
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const p: Record<string, string> = {};
  for (const { type, value: v } of seoulParts.formatToParts(date)) p[type] = v;
  return { y: p.year, m: p.month, d: p.day, time: `${p.hour}:${p.minute}`, weekday: WEEKDAY_EN.indexOf(p.weekday) };
}

/** `2026-12-11` */
export function formatDate(value: DateValue): string {
  const p = toParts(value);
  return p ? `${p.y}-${p.m}-${p.d}` : "-";
}

/** `2026-12-14 (월)` — 요일이 이미 보이던 곳에서 쓴다. */
export function formatDateWeekday(value: DateValue): string {
  const p = toParts(value);
  return p ? `${p.y}-${p.m}-${p.d} (${WEEKDAYS[p.weekday]})` : "-";
}

/** `2026-12-11 15:00` (24시간, 초 없음). 시각이 없는 `YYYY-MM-DD`는 날짜만. */
export function formatDateTime(value: DateValue): string {
  const p = toParts(value);
  if (!p) return "-";
  return p.time ? `${p.y}-${p.m}-${p.d} ${p.time}` : `${p.y}-${p.m}-${p.d}`;
}

/** `마지막 수집 2026-12-11 15:00` — 자동으로 가져온 데이터의 시각. 값이 없으면 `-`. */
export function formatCollectedAt(value: DateValue): string {
  const text = formatDateTime(value);
  return text === "-" ? "-" : `마지막 수집 ${text}`;
}

/** `2026-11-11 ~ 2026-12-11`. 둘 다 없으면 `-`. */
export function formatDateRange(from: DateValue, to: DateValue): string {
  const a = formatDate(from);
  const b = formatDate(to);
  return a === "-" && b === "-" ? "-" : `${a} ~ ${b}`;
}
