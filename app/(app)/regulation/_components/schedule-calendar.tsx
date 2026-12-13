import Link from "next/link";
import { monthDays, shiftMonth, type ScheduleItem, type ScheduleTone } from "../_lib/schedule-view";
import { MD_BORDER, MD_FIT_HEIGHT, MD_HEAD_BG } from "./master-detail";
import { viewHref } from "./view";
import type { ViewState } from "./view";

// 시행·대응 일정 탭 왼쪽 달력(2026-12-13). 서버에서 그린다(날짜·달 넘기기는 모두 주소 링크).
// - 이름표는 칸 높이에 들어가는 만큼(최대 8개) 보이고, 못 넣은 개수만 날짜 숫자 오른쪽 "+N". 이름표는 칸 폭에서 자르고 마우스를 올리면 전체 이름.
//   몇 개 들어가는지는 CSS 가 칸 높이로 정한다(container query): 날짜 줄 20px + 이름표 하나에 20px.
// - 날짜 칸을 누르면 오른쪽 목록이 그날만, 한 번 더 누르면 풀린다. 달을 넘겨도 목록은 그대로.
// - 일정 계산이 30일 전까지만 주므로(deadlines.ts) 그보다 오래된 날은 비어 있다.

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const LABEL_BG: Record<ScheduleTone, string> = { effect: "bg-[#f9d3e1]", comment: "bg-[#f8e7a6]", foreign: "bg-[#dcefc6]" };
const LEGEND = [
  { text: "시행", dot: "bg-[#e0457b]" },
  { text: "의견 마감", dot: "bg-[#e6bb12]" },
  { text: "해외", dot: "bg-[#7cbf2f]" },
  { text: "지난 일정", dot: "bg-[#c9cedb]" },
];
/** n번째 이름표(0부터)를 보일 칸 높이. 첫 이름표는 늘 보인다. Tailwind 가 읽게 글자를 풀어 쓴다 */
const LABEL_AT = [
  "block",
  "hidden [@container(min-height:60px)]:block",
  "hidden [@container(min-height:80px)]:block",
  "hidden [@container(min-height:100px)]:block",
  "hidden [@container(min-height:120px)]:block",
  "hidden [@container(min-height:140px)]:block",
  "hidden [@container(min-height:160px)]:block",
  "hidden [@container(min-height:180px)]:block",
];
/** 이름표가 n+1개만 들어가는 칸 높이에서만 보이는 "+N" */
const MORE_AT = [
  "hidden [@container(max-height:59.9px)]:inline",
  "hidden [@container(min-height:60px)_and_(max-height:79.9px)]:inline",
  "hidden [@container(min-height:80px)_and_(max-height:99.9px)]:inline",
  "hidden [@container(min-height:100px)_and_(max-height:119.9px)]:inline",
  "hidden [@container(min-height:120px)_and_(max-height:139.9px)]:inline",
  "hidden [@container(min-height:140px)_and_(max-height:159.9px)]:inline",
  "hidden [@container(min-height:160px)_and_(max-height:179.9px)]:inline",
  "hidden [@container(min-height:180px)]:inline",
];
const NAV = "inline-grid size-7 place-items-center rounded text-body text-ink hover:bg-canvas focus-visible:outline-2 focus-visible:outline-brand-sky";

export function ScheduleCalendar({ items, view, today }: { items: ScheduleItem[]; view: ViewState; today: string }) {
  const month = view.month ?? (view.day ?? today).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const days = monthDays(month);
  const byDay = new Map<string, ScheduleItem[]>();
  for (const i of items) byDay.set(i.date, [...(byDay.get(i.date) ?? []), i]);
  // 달만 바꾼다: 고른 범위·날·쪽은 그대로
  const monthHref = (to: string) => viewHref(view, { month: to });

  return (
    <section aria-label={`${y}년 ${m}월 일정 달력`} className={`flex min-w-0 flex-col rounded-card border ${MD_BORDER} bg-white px-4 pt-3 pb-4 shadow-card ${MD_FIT_HEIGHT}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-1 whitespace-nowrap">
          <Link href={monthHref(shiftMonth(month, -1))} scroll={false} aria-label="이전 달" title="이전 달" className={NAV}>
            ‹
          </Link>
          <h2 className="text-card leading-tight font-bold tracking-[-0.02em] text-ink tabular-nums">
            {y}년 {m}월
          </h2>
          <Link href={monthHref(shiftMonth(month, 1))} scroll={false} aria-label="다음 달" title="다음 달" className={NAV}>
            ›
          </Link>
          <Link href={monthHref(today.slice(0, 7))} scroll={false} title="이번 달로" className="ml-1 rounded px-1 text-body font-semibold text-brand-sky hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky">
            오늘
          </Link>
        </div>
        <ul aria-label="색 안내" className="flex flex-wrap gap-x-3 gap-y-0.5 text-sub text-ink">
          {LEGEND.map((l) => (
            <li key={l.text} className="flex items-center gap-1 whitespace-nowrap">
              <span aria-hidden="true" className={`size-2 rounded-full ${l.dot}`} />
              {l.text}
            </li>
          ))}
        </ul>
      </div>
      <div className={`grid grid-cols-7 border-t border-l border-line ${MD_HEAD_BG} text-center text-sub text-ink`}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="border-r border-b border-line py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-[minmax(60px,1fr)] grid-cols-7 border-l border-line">
        {days.map((d, i) => (
          <DayCell key={d} day={d} items={byDay.get(d) ?? []} outside={d.slice(0, 7) !== month} sunday={i % 7 === 0} today={today} view={view} month={month} />
        ))}
      </div>
    </section>
  );
}

function DayCell({ day, items, outside, sunday, today, view, month }: { day: string; items: ScheduleItem[]; outside: boolean; sunday: boolean; today: string; view: ViewState; month: string }) {
  const on = view.day === day;
  const isToday = day === today;
  const [, m, d] = day.split("-").map(Number);
  return (
    <Link
      href={viewHref(view, { day: on ? null : day, month })}
      scroll={false}
      prefetch={false}
      aria-label={`${m}월 ${d}일 일정 ${items.length}건${on ? ", 고른 날 풀기" : ""}`}
      aria-current={isToday ? "date" : undefined}
      className={`[container-type:size] flex min-w-0 flex-col gap-0.5 overflow-hidden border-r border-b border-line p-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky ${
        on ? "bg-[#e8f4fb] ring-2 ring-brand-navy ring-inset" : isToday ? "bg-canvas" : "hover:bg-canvas"
      }`}
    >
      <span className="flex items-center justify-between gap-1 text-sub leading-tight tabular-nums">
        <span
          className={
            isToday
              ? "grid h-5 min-w-5 place-items-center rounded-full bg-brand-navy px-1 font-semibold text-white"
              : `px-0.5 font-semibold ${outside ? "text-faint opacity-60" : sunday ? "text-faint" : "text-ink"}`
          }
        >
          {d}
        </span>
        {MORE_AT.slice(0, Math.max(0, items.length - 1)).map((at, n) => (
          <span key={at} className={`text-tag text-muted ${at}`}>
            +{items.length - n - 1}
          </span>
        ))}
      </span>
      {items.slice(0, LABEL_AT.length).map((i, n) => {
        const name = `${i.title} ${i.tag}`;
        return (
          <span
            key={i.id}
            title={name}
            className={`truncate rounded-sm px-1 text-tag leading-[18px] font-normal ${i.days < 0 ? "bg-line-soft text-faint" : `${LABEL_BG[i.tone]} text-black`} ${LABEL_AT[n]}`}
          >
            {name}
          </span>
        );
      })}
    </Link>
  );
}
