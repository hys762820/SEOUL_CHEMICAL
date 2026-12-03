"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LIST_CELL, viewHref } from "./view";
import type { ViewState } from "./view";

// 변경 내역·관련 법령·해외 규제 세 목록이 같이 쓰는 조각(2026-12-03 두세 줄 목록 고치기).
// - ItemLead: 품목 칸 글자(2026-12-03 제목에서 떼어 맨 왼쪽 칸으로, 보통 굵기). 칩(바탕색) 없이. "19. 글리세린", 여러 개면 "19. 글리세린 외 2", 모든 품목이면 "모든 품목".
//   품목 이름은 품목 상세 링크(밑줄은 마우스를 올렸을 때만). "외 N"은 글자(마우스를 올리면 나머지 품목 이름).
// - DateCell: 오른쪽 끝 날짜 칸. 위에서부터 "시행 2026.12.31"(굵게) / 상태 표시 / "공포 2026.12.01"(작게), 넓은 화면은 오른쪽 정렬.
//   휴대폰 폭은 제목 아래로 내려가도 세 줄 묶음은 그대로.
// - Meta: 작은 글씨 정보 줄(" · "로 잇기).
// - 칸 정의(LIST_ROW·LIST_CELL·LIST_ROW_PLAIN)는 view.ts 에 둔다("use client" 파일에서 내보낸 글자는 서버 화면에서 글자로 읽히지 않는다).

/** 품목 칸(보통 굵기·진한 색, 바탕색 없음). 휴대폰 폭은 작은 글자 한 줄 */
export function ItemCell({ children }: { children: ReactNode }) {
  return <div className={`${LIST_CELL} min-w-0 text-[12.5px] leading-snug break-words text-ink md:pt-px md:text-[13.5px]`}>{children}</div>;
}

/** 제목 줄 앞 구분 글자("법령"/"규제", 해외는 발행국): 작고 진한 남색 */
export function KindWord({ children }: { children: ReactNode }) {
  return <span className="mr-1.5 align-baseline text-[12px] font-semibold text-brand-navy">{children}</span>;
}

export function ItemLead({ items, all = false, view }: { items: { no: number; nameKo: string }[]; all?: boolean; view: ViewState }) {
  if (all) return <span>모든 품목</span>;
  if (items.length === 0) return null;
  const [first, ...rest] = items;
  return (
    <span>
      <Link
        href={viewHref(view, { tab: "items", item: first.no })}
        onClick={(e) => e.stopPropagation()}
        title={`${first.no}. ${first.nameKo} 품목 상세 보기`}
        className="underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        {first.no}. {first.nameKo}
      </Link>
      {rest.length > 0 && <span title={rest.map((i) => `${i.no}. ${i.nameKo}`).join(", ")}> 외 {rest.length}</span>}
    </span>
  );
}

export function DateCell({ main, badge, sub }: { main: ReactNode; badge?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-0.5 tabular-nums md:items-end md:text-right">
      <span className="text-[14px] font-bold whitespace-nowrap text-ink">{main}</span>
      {badge}
      {sub && <span className="text-[12.5px] whitespace-nowrap text-ink">{sub}</span>}
    </div>
  );
}

export function Meta({ parts, className = "" }: { parts: ReactNode[]; className?: string }) {
  const shown = parts.filter((p) => p !== null && p !== undefined && p !== false && p !== "");
  if (shown.length === 0) return null;
  return (
    <p className={`mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] text-ink tabular-nums ${className}`}>
      {shown.map((m, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true">·</span>}
          {m}
        </span>
      ))}
    </p>
  );
}
