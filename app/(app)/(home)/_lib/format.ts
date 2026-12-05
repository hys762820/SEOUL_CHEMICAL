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

/** 오늘(서울) "2026년 12월 5일 (토)" */
export function todayFullLabel(now: Date = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: SEOUL, year: "numeric", month: "numeric", day: "numeric", weekday: "short" })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}년 ${p.month}월 ${p.day}일 (${p.weekday})`;
}

/** 숫자에 천 단위 쉼표 */
export function num(n: number): string {
  return n.toLocaleString("ko-KR");
}
