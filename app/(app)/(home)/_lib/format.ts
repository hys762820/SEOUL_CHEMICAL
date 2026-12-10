// 홈 화면의 날짜·시각 표시. 각 분야가 ISO 글자로 주는 시각을 서울 시간으로 바꿔 보여 준다.

const SEOUL = "Asia/Seoul";

function parts(iso: string): Record<string, string> {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: SEOUL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return Object.fromEntries(fmt.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
}

/** "12.05 11:17" (서울) */
export function monthDayTime(iso: string | null | undefined): string | null {
  if (!iso || Number.isNaN(Date.parse(iso))) return null;
  const p = parts(iso);
  return `${p.month}.${p.day} ${p.hour}:${p.minute}`;
}

/** "12.05" (서울) */
export function monthDay(iso: string | null | undefined): string | null {
  if (!iso || Number.isNaN(Date.parse(iso))) return null;
  const p = parts(iso);
  return `${p.month}.${p.day}`;
}

/** "YYYY-MM-DD"(이미 서울 날짜) → "12.05" */
export function shortDate(date: string): string {
  return `${date.slice(5, 7)}.${date.slice(8, 10)}`;
}

/** 오늘(서울) "2026년 12월 5일 토요일" */
export function todayFullLabel(now: Date = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: SEOUL, year: "numeric", month: "numeric", day: "numeric", weekday: "long" })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}년 ${p.month}월 ${p.day}일 ${p.weekday}`;
}

/** 서울 날짜 "YYYY-MM-DD" */
function seoulDay(d: Date): string {
  const p = parts(d.toISOString());
  return `${p.year}-${p.month}-${p.day}`;
}

/** 오늘(서울) "YYYY-MM-DD" */
export function seoulToday(now: Date = new Date()): string {
  return seoulDay(now);
}

/** 오늘(서울)부터 그 시각의 날짜까지 며칠 남았는지(오늘 = 0). 시각이 없으면 null */
export function daysLeft(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso || Number.isNaN(Date.parse(iso))) return null;
  const a = Date.parse(`${seoulDay(now)}T00:00:00Z`);
  const b = Date.parse(`${seoulDay(new Date(iso))}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** 기사 날짜를 "오늘 / 어제 / N일 전"(서울)으로 */
export function relativeDay(iso: string | null | undefined, now: Date = new Date()): string | null {
  const d = daysLeft(iso, now);
  if (d === null) return null;
  if (d >= 0) return "오늘";
  if (d === -1) return "어제";
  return `${-d}일 전`;
}

/** 숫자에 천 단위 쉼표 */
export function num(n: number): string {
  return n.toLocaleString("ko-KR");
}

/** 지금(서울) 시·분 */
export function seoulHourMinute(now: Date = new Date()): { h: number; m: number } {
  const p = parts(now.toISOString());
  return { h: Number(p.hour), m: Number(p.minute) };
}

/** "YYYY-MM-DD"(서울 날짜) → "12.12 (금)" */
export function dateWithWeekday(date: string): string {
  const w = "일월화수목금토"[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${shortDate(date)} (${w})`;
}

/** 두 서울 날짜("YYYY-MM-DD") 사이 날 수(b − a) */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** 오늘에서 며칠 뒤인지: 내일 · 모레 · N일 뒤 */
export function daysAheadLabel(today: string, date: string): string {
  const d = daysBetween(today, date);
  return d === 1 ? "내일" : d === 2 ? "모레" : `${d}일 뒤`;
}
