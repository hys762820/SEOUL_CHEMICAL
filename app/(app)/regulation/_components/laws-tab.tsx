import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { groupLaws, hasUpcoming } from "../_lib/law-groups";
import type { LawRowView } from "../_lib/screen-data";
import type { NoticeView } from "../_lib/notice-view";
import { AppliesInfo } from "./applies-info";
import { LawGroupRow } from "./law-group-row";
import { ItemMultiSelect } from "./item-multi-select";
import type { LawGroup } from "../_lib/law-groups";
import { LIST_ANCHOR, Pager } from "./pager";
import { PAGE_SIZE } from "../_lib/screen-data";
import { LIST_MENU_ROW, shortDateTime, viewHref } from "./view";
import type { ViewState } from "./view";

// 관련 법령 탭. 화면만 그린다(자료는 screen-data.ts loadLawView 그대로).
// 감시 법령 33건을 "법률 + 시행령 + 시행규칙" 묶음 한 줄씩(세관장확인 고시는 혼자 한 줄) → 12줄(law-groups.ts).
// 순서: 묶음 이름(법률·고시 이름) 가나다순(localeCompare "ko", 2026-12-03 팀원 피드백). 머리줄 정렬은 없다. 펼친 안쪽은 법률 → 시행령 → 시행규칙 그대로.
// 쪽 넘김: 한 쪽 10줄 고정, 공통 pager.tsx. [전체]/[곧 시행·시행 예정]을 바꾸면 1쪽으로. 쪽을 넘기면 다른 줄이 그려져 펼침은 닫힌다.
// 위 줄: [전체] [곧 시행·시행 예정 N](?tab=laws&soon=1), 오른쪽 "마지막 확인 … · 감시 33건"(제목 줄 마지막 확인과 같은 시각이면 "감시 33건"만).
// 줄을 누르면(키보드로도) 아래로 펼친다: 법률·시행령·시행규칙 판, 묶음 전체 개정 이력(law-group-row.tsx).

export function LawsTab({
  rows,
  lastCheckedAt,
  headerCheckedAt,
  today,
  view,
  items,
  notices = [],
}: {
  rows: LawRowView[];
  notices?: NoticeView[]; // 입법예고·행정예고(notice-screen.ts loadNotices, 2026-12-04). 묶음마다 붙인다
  lastCheckedAt: string | null; // 법령 확인 실행이 끝난 시각
  headerCheckedAt: string | null; // 화면 제목 줄의 마지막 확인 시각
  today: string;
  view: ViewState;
  items: { no: number; nameKo: string }[]; // 품목 선택 메뉴
}) {
  // 품목 거르기(?item=19,4, 2026-12-03): 고른 품목이 관련 품목에 들어 있는 묶음만("모든 품목" 묶음은 늘 보인다). 곧 시행 거르기와 같이 쓴다
  const byItem = (g: LawGroup) =>
    view.itemList.length === 0 || Boolean(g.related?.all) || Boolean(g.related?.items.some((i) => view.itemList.includes(i.no)));
  const groups = groupLaws(rows, today, notices).filter(byItem);
  const soonCount = groups.filter(hasUpcoming).length;
  const shown = (view.soon ? groups.filter(hasUpcoming) : groups).sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const total = shown.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(view.page, pageCount);
  const pageRows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const lawText = lastCheckedAt ? shortDateTime(lastCheckedAt) : null;
  const sameAsHeader = lawText != null && headerCheckedAt != null && lawText === shortDateTime(headerCheckedAt);
  // 관련 품목 태그는 변경 내역 탭으로 간다(?item=번호)
  const tagView: ViewState = { ...view, tab: "changes", kind: null, type: null, applies: null, sort: "new", period: 7, from: null, to: null, page: 1 };
  const filterBtn = (on: boolean) =>
    `rounded-md border px-3 py-1.5 text-[14px] font-semibold ${on ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink"}`;

  return (
    <Panel>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="법령 거르기">
          <Link href={viewHref(view, { soon: false })} aria-current={!view.soon ? "true" : undefined} className={filterBtn(!view.soon)}>
            전체
          </Link>
          <Link href={viewHref(view, { soon: true })} aria-current={view.soon ? "true" : undefined} className={filterBtn(view.soon)}>
            곧 시행·시행 예정 {soonCount}
          </Link>
        </div>
        <p className="text-[13px] text-ink">
          {lawText && !sameAsHeader ? `마지막 확인 ${lawText} · ` : ""}감시 {rows.length}건
        </p>
      </div>

      {/* 목록 위 메뉴 줄(2026-12-03, 머리줄 자리): 품목 칸 위 "품목 ▾"(거르기), 이름 칸 위 "법령"(글자만), 적용 여부 칸 위 "적용 여부 (i)"(정렬은 가나다순 하나라 메뉴 없음) */}
      <div id={LIST_ANCHOR} className={`scroll-mt-4 ${LIST_MENU_ROW}`}>
        <span className="hidden md:block" />
        <div className="min-w-0">
          <ItemMultiSelect key={view.itemList.join(",")} view={view} items={items} />
        </div>
        <span>법령</span>
        <span className="inline-flex items-center">
          적용 여부
          <AppliesInfo />
        </span>
        <span className="hidden md:block" />
      </div>
      {shown.length === 0 ? (
        <p className="py-10 text-center text-[14px] text-ink">곧 시행되거나 시행 예정인 법령이 없습니다.</p>
      ) : (
        <ul className="divide-y divide-line">
          {pageRows.map((g) => (
            <LawGroupRow key={g.key} g={g} tagView={tagView} today={today} />
          ))}
        </ul>
      )}
      {total > 0 && <Pager view={view} page={page} pageCount={pageCount} total={total} />}
    </Panel>
  );
}
