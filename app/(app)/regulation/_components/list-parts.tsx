"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { popPosition, usePopSide } from "./pop-side";
import { LIST_CELL, viewHref } from "./view";
import type { ViewState } from "./view";

// 변경 내역·관련 법령·해외 규제 세 목록이 같이 쓰는 조각(2026-12-03 두세 줄 목록 고치기).
// - ItemLead: 품목 칸 글자(2026-12-03 번호 없이 "글리세린", "글루콘산소다 외 4", 굵게). 칩(바탕색) 없이. 모든 품목이면 "모든 품목".
//   품목 이름은 품목 상세 링크(밑줄은 마우스를 올렸을 때만). "외 N"은 마우스를 올리거나 키보드로 가거나 누르면 품목 전체 이름 설명 창(ItemMoreTip).
// - DateCell: 오른쪽 끝 날짜 칸. 위에서부터 "시행 2026.12.31"(굵게) / 상태 표시 / "공포 2026.12.01"(작게), 넓은 화면은 오른쪽 정렬.
//   휴대폰 폭은 제목 아래로 내려가도 세 줄 묶음은 그대로.
// - Meta: 작은 글씨 정보 줄(" · "로 잇기).
// - 칸 정의(LIST_ROW·LIST_CELL·LIST_ROW_PLAIN)는 view.ts 에 둔다("use client" 파일에서 내보낸 글자는 서버 화면에서 글자로 읽히지 않는다).

/** 품목 칸(2026-12-03: 번호 없이, 제목과 같은 크기로 굵게 — 줄에서 가장 먼저 눈에 들어오게). 바탕색 없음. 휴대폰 폭은 제목 위 한 줄 */
export function ItemCell({ children }: { children: ReactNode }) {
  return <div className={`${LIST_CELL} min-w-0 text-[14.5px] leading-snug font-bold break-words text-ink`}>{children}</div>;
}

/** 제목 줄 앞 구분 배지(변경 내역 "법령"/"규제", 처음 표의 색 그대로): 법령 = 진한 남색 바탕 흰 글씨, 규제 = 옅은 하늘색 바탕 남색 글씨 */
export function KindBadge({ law }: { law: boolean }) {
  return (
    <span
      className={`mr-2.5 inline-block rounded px-1.5 py-px align-[1px] text-[11px] font-bold ${law ? "bg-brand-navy text-white" : "bg-brand-sky-pale text-brand-navy"}`}
    >
      {law ? "법령" : "규제"}
    </span>
  );
}

/** 제목 오른쪽 원문 링크(도착지 이름, 예: "시행령 원문 ↗"). 새 탭. 줄 펼치기와 따로 */
export function SourceLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="ml-4 align-baseline text-[12.5px] font-semibold whitespace-nowrap text-brand-sky hover:underline"
    >
      {label} ↗
    </a>
  );
}

/** 제목 줄 앞 구분 글자(해외 규제 발행국): 작고 진한 남색 */
export function KindWord({ children }: { children: ReactNode }) {
  return <span className="mr-2.5 align-baseline text-[12px] font-semibold text-brand-navy">{children}</span>;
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
        {first.nameKo}
      </Link>
      {rest.length > 0 && <ItemMoreTip count={rest.length} names={items.map((i) => i.nameKo)} />}
    </span>
  );
}

/**
 * 품목 칸 "외 N"(2026-12-03): 마우스를 올리거나 키보드 초점이 가면 품목 전체 이름("인산, 염화암모늄") 작은 설명 창, 휴대폰은 누르면(한 번 더 누르면 닫힘).
 * 창은 (i) 창처럼 옆에 띄운다(pop-side.ts: 넓은 화면은 오른쪽 옆, 자리가 모자라면 왼쪽 옆, 휴대폰 폭은 아래). Esc·바깥을 누르면 닫힌다.
 * 누름은 줄 펼치기(변경 내역·관련 법령)로 이어지지 않는다.
 */
function ItemMoreTip({ count, names }: { count: number; names: string[] }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // 눌러서 연 것(마우스·초점이 나가도 열려 있음)
  const box = useRef<HTMLSpanElement>(null);
  const pop = usePopSide(box, 220);
  const id = useId();
  const text = names.join(", ");

  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
      setPinned(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const show = () => {
    pop.measure();
    setOpen(true);
  };
  const hide = () => {
    if (!pinned) setOpen(false);
  };

  return (
    <span ref={box} className="relative inline-block" onMouseEnter={show} onMouseLeave={hide}>
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        aria-label={`외 ${count}, 품목 전체: ${text}`}
        aria-expanded={open}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.stopPropagation();
          const next = !(open && pinned);
          if (next) pop.measure();
          setOpen(next);
          setPinned(next);
        }}
        className="ml-1 cursor-help rounded font-bold text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        외 {count}
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className={`absolute z-20 block w-max max-w-[220px] ${popPosition(pop.side)} rounded-lg border border-line bg-white px-2.5 py-1.5 text-left text-[12px] leading-snug font-normal break-keep text-ink shadow-md`}
        >
          {text}
        </span>
      )}
    </span>
  );
}

export function DateCell({ main, badge, sub }: { main: ReactNode; badge?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1 tabular-nums md:items-end md:text-right">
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
