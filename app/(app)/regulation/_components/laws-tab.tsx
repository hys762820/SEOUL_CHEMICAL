import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { groupLaws, hasUpcoming } from "../_lib/law-groups";
import type { LawRowView } from "../_lib/screen-data";
import { AppliesInfo } from "./applies-info";
import { LawGroupRow } from "./law-group-row";
import { Pager } from "./pager";
import { LAWS_COLS_MD, shortDateTime, viewHref } from "./view";
import type { ViewState } from "./view";

// 관련 법령 탭. 화면만 그린다(자료는 screen-data.ts loadLawView 그대로).
// 감시 법령 33건을 "법률 + 시행령 + 시행규칙" 묶음 한 줄씩(세관장확인 고시는 혼자 한 줄) → 12줄(law-groups.ts).
// 순서: 묶음 이름(법률·고시 이름) 가나다순(localeCompare "ko", 2026-12-03 팀원 피드백). 머리줄 정렬은 없다. 펼친 안쪽은 법률 → 시행령 → 시행규칙 그대로.
// 쪽 넘김: 한 쪽 10줄(?size=20|50), 공통 pager.tsx. [전체]/[곧 시행·시행 예정]을 바꾸면 1쪽으로. 쪽을 넘기면 다른 줄이 그려져 펼침은 닫힌다.
// 위 줄: [전체] [곧 시행·시행 예정 N](?tab=laws&soon=1), 오른쪽 "마지막 확인 … · 감시 33건"(제목 줄 마지막 확인과 같은 시각이면 "감시 33건"만).
// 줄을 누르면(키보드로도) 아래로 펼친다: 법률·시행령·시행규칙 판, 묶음 전체 개정 이력(law-group-row.tsx).

export function LawsTab({
  rows,
  lastCheckedAt,
  headerCheckedAt,
  today,
  view,
}: {
  rows: LawRowView[];
  lastCheckedAt: string | null; // 법령 확인 실행이 끝난 시각
  headerCheckedAt: string | null; // 화면 제목 줄의 마지막 확인 시각
  today: string;
  view: ViewState;
}) {
  const groups = groupLaws(rows, today);
  const soonCount = groups.filter(hasUpcoming).length;
  const shown = (view.soon ? groups.filter(hasUpcoming) : groups).sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const total = shown.length;
  const pageCount = Math.max(1, Math.ceil(total / view.size));
  const page = Math.min(view.page, pageCount);
  const pageRows = shown.slice((page - 1) * view.size, page * view.size);
  const first = total ? (page - 1) * view.size + 1 : 0;
  const last = total ? first + pageRows.length - 1 : 0;
  const lawText = lastCheckedAt ? shortDateTime(lastCheckedAt) : null;
  const sameAsHeader = lawText != null && headerCheckedAt != null && lawText === shortDateTime(headerCheckedAt);
  // 관련 품목 태그는 바뀐 내역 탭으로 간다(?item=번호)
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

      <div className="overflow-hidden rounded-xl border border-line">
        {/* 머리줄: 줄과 같은 칸 정의. 휴대폰 폭에서는 숨기고 줄이 세로로 쌓인다 */}
        <div className={`hidden gap-x-3 bg-canvas px-3 py-2 text-[13px] font-bold text-brand-navy md:grid md:items-center ${LAWS_COLS_MD}`}>
          <span>법령 (법률·시행령·시행규칙 묶음)</span>
          <span>최근 공포</span>
          <span>시행</span>
          <span className="inline-flex items-center">
            적용 여부
            <AppliesInfo />
          </span>
          <span>관련 품목</span>
          <span className="text-right">원문</span>
        </div>
        {shown.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-ink">곧 시행되거나 시행 예정인 법령이 없습니다.</p>
        ) : (
          <ul>
            {pageRows.map((g, i) => (
              <LawGroupRow key={g.key} g={g} odd={i % 2 === 1} tagView={tagView} />
            ))}
          </ul>
        )}
      </div>
      {total > 0 && (
        <div className="mt-3">
          <p className="text-[12.5px] text-ink tabular-nums">
            전체 {total}건 중 {first}~{last}
          </p>
          <Pager view={view} page={page} pageCount={pageCount} size={view.size} />
        </div>
      )}
    </Panel>
  );
}
