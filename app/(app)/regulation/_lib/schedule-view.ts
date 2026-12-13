// 시행·대응 일정 탭의 화면용 값(2026-12-13). 날짜 계산은 deadlines.ts, 여기는 줄 모양·범위·달력 칸만(DB 를 읽지 않는 순수 함수).

import { haystackOf, matchesAll, type SearchHaystack } from "./list-search";
import type { Schedule } from "./deadlines";
import type { ScheduleRange } from "../_components/view";

/** 색 갈래: 시행(적용 종료·품목 지정 포함) / 의견 마감 / 해외 시행 */
export type ScheduleTone = "effect" | "comment" | "foreign";

export type ScheduleItem = {
  id: string;
  date: string;
  days: number; // 오늘 = 0, 지난 것은 음수
  tag: string; // 이름표 글자: 시행 / 의견 마감 / 적용 종료
  tone: ScheduleTone;
  title: string;
  sub: string; // "글루콘산소다 외 4개 · 2026-09-22 공포"
  href: string | null; // 규제 화면의 근거 줄, 못 찾으면 원문 주소
  external: boolean; // 원문이라 새 창으로 여는지
  hay: SearchHaystack;
};

export type ScheduleNames = {
  itemName: (no: number) => string | undefined;
  itemWords: (no: number) => readonly string[];
  country: (code: string) => string;
  /** 규제 화면 안의 근거 줄 주소. 못 찾으면 null */
  linkOf: (row: Schedule) => string | null;
  /** 예고 줄의 출처(국민참여입법센터·관보·기관) */
  noticeSource: (row: Schedule) => string | null;
};

const isForeign = (r: Pick<Schedule, "id">) => r.id.startsWith("foreign:");

/** 줄 설명의 뒤쪽: 법령은 공포일(일부 조항이면 그 말), 예고는 출처, 해외는 나라 */
function sourceText(r: Schedule, names: ScheduleNames): string {
  if (isForeign(r)) return `해외 · ${names.country(r.source.replace(/^해외 · /, ""))}`;
  if (r.kind === "지정 변경") return "품목 지정 변경";
  if (r.id.startsWith("notice:")) return names.noticeSource(r) ?? r.source;
  if (r.kind === "일부 조항 시행") return "일부 조항 시행";
  if (r.version?.promulgatedOn) return `${r.version.promulgatedOn} ${r.version.word}`;
  return r.source;
}

export function toScheduleItem(r: Schedule, names: ScheduleNames): ScheduleItem {
  const first = r.items[0] == null ? undefined : (names.itemName(r.items[0]) ?? `품목 ${r.items[0]}`);
  const itemsText = r.all ? "모든 품목" : first ? (r.items.length > 1 ? `${first} 외 ${r.items.length - 1}개` : first) : null;
  const source = sourceText(r, names);
  const inner = names.linkOf(r);
  const outer = /^https?:\/\//i.test(r.href) ? r.href : null;
  const tag = r.kind === "의견 마감" || r.kind === "적용 종료" ? r.kind : "시행";
  return {
    id: r.id,
    date: r.date,
    days: r.days,
    tag,
    tone: r.kind === "의견 마감" ? "comment" : isForeign(r) ? "foreign" : "effect",
    title: r.title,
    sub: [itemsText, source].filter(Boolean).join(" · "),
    href: inner ?? outer,
    external: inner == null && outer != null,
    hay: haystackOf([r.title, tag, r.kind, source, itemsText, r.date, ...r.items.flatMap((no) => [names.itemName(no), ...names.itemWords(no)])]),
  };
}

export function inRange(days: number, range: ScheduleRange): boolean {
  if (range === "past") return days < 0;
  return days >= 0 && (range === "all" || days <= range);
}

export const searchItems = (items: readonly ScheduleItem[], terms: readonly string[]) => items.filter((i) => matchesAll(i.hay, terms));

/** 목록 순서: 오늘에 가까운 날부터(지난 일정은 최근 것부터). 같은 날은 이름 순 */
export const nearestFirst = (a: ScheduleItem, b: ScheduleItem) => Math.abs(a.days) - Math.abs(b.days) || a.title.localeCompare(b.title, "ko");

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** 그 달 달력의 날짜들(일요일부터, 앞뒤 달 날짜를 채워 주 단위로) */
export function monthDays(month: string): string[] {
  const start = new Date(`${month}-01T00:00:00Z`);
  const next = new Date(`${shiftMonth(month, 1)}-01T00:00:00Z`);
  const lead = start.getUTCDay();
  const length = Math.round((next.getTime() - start.getTime()) / 86_400_000);
  const cells = Math.ceil((lead + length) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => new Date(start.getTime() + (i - lead) * 86_400_000).toISOString().slice(0, 10));
}
