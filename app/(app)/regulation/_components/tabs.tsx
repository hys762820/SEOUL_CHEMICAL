import Link from "next/link";
import { Suspense } from "react";
import type { ScheduleData } from "../_lib/schedule-load";
import { inRange } from "../_lib/schedule-view";
import { viewHref } from "./view";
import type { Tab, ViewState } from "./view";
import { TAB_LIST, tabClass } from "@/lib/shared/tab-style";

// 탭 5개. 하위 주소 대신 ?tab=... 으로 나눈다. 관련 법령 탭은 2026-12-07(51단계) 변경 내역 탭 안 "감시 중인 법령" 보기로 옮겼다(옛 ?tab=laws 도 그리로).
const TABS: { tab: Tab; label: string }[] = [
  { tab: "changes", label: "변경 내역" },
  { tab: "schedule", label: "시행·대응 일정" },
  { tab: "items", label: "현재 적용 규제" },
  { tab: "overseas", label: "해외 규제" },
  { tab: "recipients", label: "알림 받는 사람" },
];

/** 탭 이름 옆 7일 이내 일정 수(남색 동그라미). 0건이거나 읽지 못했으면 없음 */
async function SoonCount({ schedule }: { schedule: Promise<ScheduleData | null> }) {
  const n = (await schedule)?.items.filter((i) => inRange(i.days, 7)).length ?? 0;
  if (n === 0) return null;
  return (
    <span aria-label={`7일 이내 ${n}건`} className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand-navy px-1 text-tag leading-none font-semibold text-white tabular-nums">
      {n}
    </span>
  );
}

/** schedule: 일정 읽기(page.tsx). 화면이 기다리지 않게 건수만 나중에 채운다 */
export function Tabs({ view, schedule }: { view: ViewState; schedule: Promise<ScheduleData | null> }) {
  return (
    <nav className={`mb-4 ${TAB_LIST}`}>
      {TABS.map((t) => {
        const active = view.tab === t.tab;
        return (
          <Link
            key={t.tab}
            // 탭 버튼으로 변경 내역에 갈 때는 품목 거르기를 넘기지 않는다(전체 목록). 품목 거르기는 [이 품목 변경 내역],
            // 관련 품목 태그, 카드의 해당 품목 태그, 품목 선택 상자로만 건다. 다른 탭으로는 item을 넘긴다(품목 탭에서 그 품목이 골라짐).
            // 해외 규제 탭으로는 품목 거르기를 넘기지 않는다. 기간·검색어는 넘긴다(62단계).
            href={viewHref(view, tabChange(t.tab))}
            className={tabClass(active)}
            aria-current={active ? "page" : undefined}
          >
            {t.label}
            {t.tab === "schedule" && (
              <Suspense fallback={null}>
                <SoonCount schedule={schedule} />
              </Suspense>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * 탭 버튼 주소에서 바꿀 것. 변경 내역·해외 규제로 갈 때는 품목을 넘기지 않는다. 검색어(?q=, 61단계)와 기간(62단계: 모든 목록 기본 90일이 같아져
 * 해외 규제를 오갈 때 기본값으로 되돌리던 것을 없앰)은 그대로 넘긴다.
 */
function tabChange(tab: Tab): Partial<ViewState> {
  // 해외 규제 탭 버튼은 머리줄 조건(나라·문서 종류·정렬)도 기본값으로 돌린다(다른 탭에서 오면 주소에 없어 이미 기본값)
  if (tab === "overseas") return { tab, item: null, countries: [], docKind: null, overseasSort: "pub" };
  if (tab === "schedule") return { tab, range: 30, month: null, day: null };
  if (tab === "changes") return { tab, item: null, lawWatch: false };
  return { tab };
}
