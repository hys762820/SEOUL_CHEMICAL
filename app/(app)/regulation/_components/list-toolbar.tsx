import Link from "next/link";
import type { ReactNode } from "react";
import { PeriodRange } from "./period-range";
import { PERIOD_LABEL, viewHref } from "./view";
import type { Period, ViewState } from "./view";

// 왼쪽 표 상자 바로 위 한 줄(2026-12-05): 왼쪽에 글자(변경 내역 | 입법·행정예고, 감시 건수 등), 오른쪽 끝에 붙어 있는 버튼 묶음.
// 휴대폰 폭에서 넘치면 줄바꿈한다.
// - PeriodButtons: [최근 7일][최근 30일][최근 90일][기간 설정](period-range.tsx 를 그 자리에서 연다). [전체 기간]은 기간 설정 상자 맨 위로 옮겼다(2026-12-08).
//   주소 ?period=7|30|90|all, ?from=&to= 그대로.
// - ButtonGroup: 붙어 있는 링크 버튼 묶음(관련 법령 [전체][곧 시행·시행 예정], 시행·대응 일정 범위). count 를 주면 글자 옆에 건수.
// 고른 버튼은 남색 바탕 흰 글자, 나머지는 흰 바탕.

export function ListToolbar({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">{left}</div>
      {/* 오른쪽: 검색창 + 기간 버튼 등(2026-12-08). 넓은 화면에서는 줄바꿈 대신 검색창 폭을 줄인다 */}
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 sm:flex-nowrap">{right}</div>
    </div>
  );
}

const BTN = "px-3 py-1 text-body font-semibold whitespace-nowrap";
const on = (active: boolean) => (active ? "bg-brand-navy text-white" : "bg-white text-ink hover:bg-canvas");

/** 붙어 있는 링크 버튼 묶음 */
export function ButtonGroup({ label, buttons }: { label: string; buttons: { text: string; count?: number; href: string; active: boolean }[] }) {
  return (
    <div className="inline-flex max-w-full flex-wrap rounded-md border border-line" role="group" aria-label={label}>
      {buttons.map((b, i) => (
        <Link
          key={b.text}
          href={b.href}
          aria-current={b.active ? "true" : undefined}
          className={`${BTN} ${i > 0 ? "border-l border-line" : ""} ${i === 0 ? "rounded-l-md" : ""} ${i === buttons.length - 1 ? "rounded-r-md" : ""} ${on(b.active)}`}
        >
          {b.text}
          {b.count != null && <span className="ml-1 font-normal tabular-nums">{b.count}</span>}
        </Link>
      ))}
    </div>
  );
}

/** 기간 버튼 묶음: [최근 7일][최근 30일][최근 90일][기간 설정(전체 기간·직접 지정)]. 기본값은 모든 목록 90일(62단계) — 주소에는 기본값이 아닐 때만 남는다(view.ts) */
export function PeriodButtons({ view }: { view: ViewState }) {
  const quick: Period[] = [7, 30, 90];
  return (
    <div className="inline-flex max-w-full flex-wrap rounded-md border border-line text-body [&>div:last-child]:ml-auto" role="group" aria-label="기간">
      {quick.map((p, i) => {
        const active = view.period === p;
        return (
          <Link
            key={String(p)}
            href={viewHref(view, { period: p, from: null, to: null })}
            aria-current={active ? "true" : undefined}
            className={`${BTN} ${i === 0 ? "rounded-l-md" : "border-l border-line"} ${on(active)}`}
          >
            {PERIOD_LABEL[String(p)]}
          </Link>
        );
      })}
      {/* [기간 설정]: 누르면 그 자리에서 상자(period-range.tsx): 맨 위 "전체 기간", 아래 시작일·종료일. 골라져 있으면 남색 + "전체 기간" 또는 "26.01.01~26.12.08"과 ✕ */}
      <PeriodRange key={`${view.from}~${view.to}`} view={view} />
    </div>
  );
}
