import { searchTerms } from "../_lib/list-search";
import type { ScheduleData } from "../_lib/schedule-load";
import { inRange, searchItems } from "../_lib/schedule-view";
import { FitFrame } from "./fit-frame";
import { ButtonGroup, ListToolbar } from "./list-toolbar";
import { ScheduleCalendar } from "./schedule-calendar";
import { SCHEDULE_RANGES, ScheduleList } from "./schedule-list";
import { SearchRow } from "./search-row";
import { viewHref } from "./view";
import type { ViewState } from "./view";

// 시행·대응 일정 탭(2026-12-13, 변경 내역 안의 접는 칸을 옮김): 위 한 줄(받지 못한 출처 · 검색창 · 범위 버튼) → 왼쪽 달력 + 오른쪽 목록(약 1.15 : 1, 같은 높이).
// - 범위 버튼(7일·30일·전체·지난 30일)은 목록만 거른다. 달력은 늘 그 달 전체(지난 일정은 회색). 검색어는 둘 다 거르고 버튼 안 건수에도 반영한다.
// - 달력에서 날짜를 고르면 목록이 범위와 상관없이 그날 일정만 보인다. 범위 버튼을 누르면 고른 날은 풀린다.
// - 높이·한 쪽 줄 수는 다른 탭과 같은 틀(fit-frame.tsx)이 정한다.

export function ScheduleTab({ data, view, today }: { data: ScheduleData | null; view: ViewState; today: string }) {
  if (!data) {
    return <p className="rounded-card border border-line bg-white px-4 py-10 text-center text-body text-ink">일정을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.</p>;
  }
  const terms = searchTerms(view.q);
  const items = terms.length ? searchItems(data.items, terms) : data.items;
  return (
    <div>
      <ListToolbar
        left={data.missing.length > 0 && <p className="text-sub text-ink">일부 출처를 받지 못했어요: {data.missing.join(", ")}</p>}
        right={
          <>
            <SearchRow view={view} />
            <ButtonGroup
              label="일정 범위"
              buttons={SCHEDULE_RANGES.map((r) => ({
                text: r.label,
                count: items.filter((i) => inRange(i.days, r.range)).length,
                href: viewHref(view, { range: r.range, day: null }),
                active: !view.day && view.range === r.range,
              }))}
            />
          </>
        }
      />
      <FitFrame size={view.size} page={view.page} className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <ScheduleCalendar items={items} view={view} today={today} />
        <ScheduleList items={items} view={view} terms={terms} />
      </FitFrame>
    </div>
  );
}
