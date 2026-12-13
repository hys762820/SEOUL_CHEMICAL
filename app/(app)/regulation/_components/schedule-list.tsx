import Link from "next/link";
import { inRange, nearestFirst, type ScheduleItem, type ScheduleTone } from "../_lib/schedule-view";
import { DdayBadge } from "./dday-badge";
import { Marked } from "./marked";
import { FIT_ROW, MD_BORDER, MD_FIT_HEIGHT, MD_HEAD_BG, fitList } from "./master-detail";
import { LIST_ANCHOR, Pager } from "./pager";
import { SearchEmpty } from "./search-row";
import { viewHref } from "./view";
import type { ScheduleRange, ViewState } from "./view";

// 시행·대응 일정 탭 오른쪽 목록(2026-12-13). 상세 칸은 없고, 줄을 누르면 그 일정의 근거 줄(변경 내역·예고·해외 규제)로 간다.
// 근거 줄을 못 찾은 일정은 원문을 새 창으로 연다(schedule-load.ts linkOf). 날짜 가까운 순, 쪽 넘김은 다른 탭과 같다.

export const SCHEDULE_RANGES: { range: ScheduleRange; label: string; head: string }[] = [
  { range: 7, label: "7일", head: "다가오는 일정 7일" },
  { range: 30, label: "30일", head: "다가오는 일정 30일" },
  { range: "all", label: "전체", head: "다가오는 일정 전체" },
  { range: "past", label: "지난 30일", head: "지난 일정 30일" },
];

const TAG: Record<ScheduleTone, string> = {
  effect: "bg-[#f9d3e1] text-[#b8285c]",
  comment: "bg-[#f8e7a6] text-[#8a6d00]",
  foreign: "bg-[#dcefc6] text-[#4d7f17]",
};

/** 상세 화면과 같은 D-N 배지. 지난 것은 회색 */
function DayBadge({ days }: { days: number }) {
  if (days >= 0) return <DdayBadge days={days} />;
  return <span className="inline-block rounded-full bg-line-soft px-2 py-0.5 text-body font-semibold whitespace-nowrap text-muted">{-days}일 지남</span>;
}

export function ScheduleList({ items, view, terms }: { items: ScheduleItem[]; view: ViewState; terms: readonly string[] }) {
  const shown = items.filter((i) => (view.day ? i.date === view.day : inRange(i.days, view.range))).sort(nearestFirst);
  const pageCount = Math.max(1, Math.ceil(shown.length / view.size));
  const page = Math.min(view.page, pageCount);
  const rows = shown.slice((page - 1) * view.size, page * view.size);
  const [, m, d] = (view.day ?? "").split("-").map(Number);
  const head = view.day ? `${m}월 ${d}일 일정` : SCHEDULE_RANGES.find((r) => r.range === view.range)!.head;

  return (
    <section id={LIST_ANCHOR} aria-label="일정 목록" data-list-box className={`flex min-w-0 scroll-mt-4 flex-col rounded-card border ${MD_BORDER} bg-white shadow-card ${MD_FIT_HEIGHT}`}>
      <div data-list-head className={`flex items-center gap-1 rounded-t-card border-b ${MD_BORDER} ${MD_HEAD_BG} px-4 py-2.5 text-body font-semibold text-muted`}>
        <h2 className="min-w-0 truncate tabular-nums">
          {head} · {shown.length}건
        </h2>
        {view.day && (
          <Link
            href={viewHref(view, { day: null, month: view.month ?? view.day.slice(0, 7) })}
            scroll={false}
            aria-label={`${m}월 ${d}일 고르기 풀기`}
            title="날짜 고르기 풀기"
            className="-my-1 inline-grid size-7 shrink-0 place-items-center rounded text-body text-muted hover:bg-white hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            ✕
          </Link>
        )}
      </div>
      {rows.length === 0 ? (
        <div className="flex-1 px-4 py-10 text-center text-body text-ink">{terms.length ? <SearchEmpty view={view} /> : view.day ? "이날은 일정이 없습니다." : "이 기간에 일정이 없습니다."}</div>
      ) : (
        <div className="flex-1 md:min-h-0 md:overflow-y-auto">
          <ul data-fit-list className={`divide-y divide-line-soft ${fitList(rows.length, view.size)}`}>
            {rows.map((i) => (
              <li key={i.id} className={FIT_ROW}>
                <Row item={i} terms={terms} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {shown.length > 0 && (
        <div data-list-foot className="flex min-h-[57px] flex-col justify-center border-t border-line-soft px-4 py-3">
          <Pager view={view} page={page} pageCount={pageCount} total={shown.length} className="" />
        </div>
      )}
    </section>
  );
}

function Row({ item: i, terms }: { item: ScheduleItem; terms: readonly string[] }) {
  // 줄 높이·쪽 넘김 줄 높이는 고정: 날짜를 고를 때마다 한 쪽 줄 수를 다시 재서 한 번 더 읽지 않게(fit-frame.tsx)
  const box = "md:grow grid grid-cols-[42px_76px_minmax(0,1fr)_12px] min-h-[50px] items-center gap-x-2 px-4 py-2";
  const link = `relative ${box} hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky`;
  const body = (
    <>
      <time dateTime={i.date} title={i.date} className="text-body font-semibold text-ink tabular-nums">
        {i.date.slice(5)}
      </time>
      <span>
        <DayBadge days={i.days} />
      </span>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={`shrink-0 rounded-sm px-1.5 text-tag leading-[18px] font-semibold ${TAG[i.tone]}`}>{i.tag}</span>
          <span title={i.title} className="min-w-0 truncate text-body leading-normal font-normal text-ink">
            <Marked text={i.title} terms={terms} />
          </span>
        </span>
        <span title={i.sub} className="block truncate text-sub leading-normal text-muted">
          <Marked text={i.sub} terms={terms} />
        </span>
      </span>
      <span aria-hidden="true" className="text-right text-body text-faint">
        {i.href ? "›" : ""}
      </span>
    </>
  );
  if (!i.href) return <div data-row className={box}>{body}</div>;
  return i.external ? (
    <a href={i.href} target="_blank" rel="noopener noreferrer" data-row className={link}>
      {body}
      <span className="sr-only">원문, 새 창에서 열림</span>
    </a>
  ) : (
    <Link href={i.href} prefetch={false} data-row className={link}>
      {body}
    </Link>
  );
}
