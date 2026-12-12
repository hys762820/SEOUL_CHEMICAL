"use client";

// 기간 설정. 시작일·종료일(input type=date) + [적용]. 새 패키지 없음.
// - RangeForm: 날짜 두 칸 + [적용] 상자(2026-12-05 떼어 냄).
// - PeriodRange: 표 위 기간 버튼 묶음의 [기간 설정] 단추(list-toolbar.tsx PeriodButtons). 누르면 그 자리에서 상자:
//   맨 위 "전체 기간" 글자 버튼(누르면 바로 ?period=all, 상자 닫힘) + 그 아래 RangeForm(2026-12-08, 바깥 [전체 기간] 버튼을 옮김).
//   전체 기간이나 직접 지정 기간이 골라져 있으면 단추가 남색이고 글자가 "전체 기간" / "26.01.01~26.12.08". 옆 ✕ 는 기본 기간(최근 90일)으로 되돌림.
// 종료일을 비우면 오늘까지, 시작일을 비우면 처음부터(둘 다 비우면 전체 기간). 시작일이 종료일보다 늦으면 [적용]을 막고 한 줄 안내.
// 적용하면 ?from=YYYY-MM-DD&to=YYYY-MM-DD 주소로 간다(다른 거르기·품목은 그대로, 1쪽으로). Esc 또는 바깥을 누르면 닫힌다.
// 날짜 칸은 min 2000-01-01 · max 2099-12-31(연도 4자리를 치면 바로 월로 넘어간다). 범위 밖이면 [적용]을 막고 한 줄 안내(남색 글씨, 빨간색 없음).
// 브라우저 기본 검사 말풍선 대신 이 안내를 쓰려고 form 에 noValidate.

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { LIST_DEFAULT_PERIOD, rangeButtonText, viewHref } from "./view";
import type { ViewState } from "./view";

/** 날짜 칸 범위(연도 4자리) */
export const DATE_MIN = "2000-01-01";
export const DATE_MAX = "2099-12-31";
const outOfRange = (d: string) => d !== "" && (d < DATE_MIN || d > DATE_MAX);

/** 시작일·종료일 + [적용] 상자. 적용하면 그 기간 주소로 가고 onDone 을 부른다 */
export function RangeForm({ view, onDone, className = "", id }: { view: ViewState; onDone?: () => void; className?: string; id?: string }) {
  const router = useRouter();
  const [from, setFrom] = useState(view.from ?? "");
  const [to, setTo] = useState(view.to ?? "");
  const badRange = outOfRange(from) || outOfRange(to);
  const reversed = !badRange && from !== "" && to !== "" && from > to;

  function apply(e: React.FormEvent) {
    e.preventDefault();
    if (badRange || reversed) return;
    onDone?.();
    router.push(viewHref(view, { period: "range", from: from || null, to: to || null }));
  }

  return (
    <form id={id} role="group" aria-label="기간 설정" onSubmit={apply} noValidate className={`text-body font-normal text-ink ${className}`}>
      <label className="mb-2 flex items-center justify-between gap-2">
        <span className="text-ink">시작일</span>
        <input
          type="date"
          value={from}
          min={DATE_MIN}
          max={DATE_MAX}
          aria-invalid={outOfRange(from) || undefined}
          onChange={(e) => setFrom(e.target.value)}
          className="w-[150px] rounded-md border border-line px-2 py-1"
        />
      </label>
      <label className="mb-2 flex items-center justify-between gap-2">
        <span className="text-ink">종료일</span>
        <input
          type="date"
          value={to}
          min={DATE_MIN}
          max={DATE_MAX}
          aria-invalid={outOfRange(to) || undefined}
          onChange={(e) => setTo(e.target.value)}
          className="w-[150px] rounded-md border border-line px-2 py-1"
        />
      </label>
      <p className="mb-2 text-sub text-ink">종료일을 비우면 오늘까지, 시작일을 비우면 처음부터</p>
      {badRange && (
        <p role="alert" className="mb-2 text-sub font-semibold text-brand-navy">
          2000년부터 2099년 사이 날짜를 넣어 주세요.
        </p>
      )}
      {reversed && (
        <p role="alert" className="mb-2 text-sub font-semibold text-brand-navy">
          시작일이 종료일보다 늦습니다. 날짜를 고쳐 주세요.
        </p>
      )}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={badRange || reversed}
          className="rounded-md bg-brand-navy px-3 py-1 font-semibold text-white hover:bg-brand-navy-hover disabled:cursor-not-allowed disabled:opacity-40"
        >
          적용
        </button>
      </div>
    </form>
  );
}

export function PeriodRange({ view }: { view: ViewState }) {
  const router = useRouter();
  const active = view.period === "range" || view.period === "all";
  const isAll = view.period === "all";
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative flex">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        aria-pressed={active}
        title={isAll ? "전체 기간 (누르면 고치기)" : active ? `기간 ${view.from ?? "처음"} ~ ${view.to ?? "오늘"} (누르면 고치기)` : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`border-l border-line px-3 py-1 font-semibold tabular-nums ${active ? "bg-brand-navy text-white" : "rounded-r-md bg-white text-ink"}`}
      >
        {rangeButtonText(view)}
      </button>
      {active && (
        <button
          type="button"
          aria-label={`기간 풀기(최근 ${LIST_DEFAULT_PERIOD}일)`}
          title={`기간 풀기(최근 ${LIST_DEFAULT_PERIOD}일)`}
          onClick={() => router.push(viewHref(view, { period: LIST_DEFAULT_PERIOD, from: null, to: null }))}
          className="rounded-r-md border-l border-white/30 bg-brand-navy px-1.5 py-1 text-tag text-white hover:bg-brand-navy-hover focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          ✕
        </button>
      )}
      {open && (
        <div role="dialog" aria-label="기간 설정" className="absolute top-full right-0 z-30 mt-1 max-h-[75dvh] w-[260px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-line bg-white p-3 shadow-md">
          {/* 전체 기간(2026-12-08): 누르면 바로 적용·상자 닫힘. 골라져 있으면 굵게 + 앞에 ✓ */}
          <button
            type="button"
            aria-pressed={isAll}
            onClick={() => {
              setOpen(false);
              router.push(viewHref(view, { period: "all", from: null, to: null }));
            }}
            className={`mb-3 block w-full rounded-md px-2 py-1.5 text-left text-body text-ink hover:bg-canvas ${isAll ? "font-bold" : "font-semibold"}`}
          >
            {isAll ? "✓ " : ""}전체 기간
          </button>
          <div className="mb-3 border-t border-line-soft" />
          <RangeForm id={id} view={view} onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
