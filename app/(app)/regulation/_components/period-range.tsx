"use client";

// 기간 버튼 줄의 [기간 설정]. 누르면 작은 상자: 시작일·종료일(input type=date) + [적용]. 새 패키지 없음.
// 종료일을 비우면 오늘까지, 시작일을 비우면 처음부터(둘 다 비우면 전체 기간). 시작일이 종료일보다 늦으면 [적용]을 막고 한 줄 안내.
// 적용하면 ?from=YYYY-MM-DD&to=YYYY-MM-DD 주소로 간다(다른 거르기·품목은 그대로, 1쪽으로). Esc 또는 바깥을 누르면 닫힌다.

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { viewHref } from "./view";
import type { ViewState } from "./view";

export function PeriodRange({ view }: { view: ViewState }) {
  const router = useRouter();
  const active = view.period === "range";
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(view.from ?? "");
  const [to, setTo] = useState(view.to ?? "");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const reversed = from !== "" && to !== "" && from > to;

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

  function apply(e: React.FormEvent) {
    e.preventDefault();
    if (reversed) return;
    setOpen(false);
    router.push(viewHref(view, { period: "range", from: from || null, to: to || null }));
  }

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        aria-pressed={active}
        onClick={() => {
          if (!open) {
            setFrom(view.from ?? "");
            setTo(view.to ?? "");
          }
          setOpen((v) => !v);
        }}
        className={`border-l border-line px-3 py-1 font-semibold ${active ? "bg-brand-navy text-white" : "bg-white text-muted hover:text-ink"}`}
      >
        기간 설정
      </button>
      {open && (
        <form
          id={id}
          role="dialog"
          aria-label="기간 설정"
          onSubmit={apply}
          className="absolute top-9 right-0 z-30 w-[260px] rounded-lg border border-line bg-white p-3 text-[12.5px] text-ink shadow-md"
        >
          <label className="mb-2 flex items-center justify-between gap-2">
            <span className="text-muted">시작일</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-[150px] rounded-md border border-line px-2 py-1"
            />
          </label>
          <label className="mb-2 flex items-center justify-between gap-2">
            <span className="text-muted">종료일</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-[150px] rounded-md border border-line px-2 py-1"
            />
          </label>
          <p className="mb-2 text-[11.5px] text-faint">종료일을 비우면 오늘까지, 시작일을 비우면 처음부터</p>
          {reversed && (
            <p role="alert" className="mb-2 text-[11.5px] font-semibold text-brand-navy">
              시작일이 종료일보다 늦습니다. 날짜를 고쳐 주세요.
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={reversed}
              className="rounded-md bg-brand-navy px-3 py-1 font-semibold text-white hover:bg-brand-navy-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              적용
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
