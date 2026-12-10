"use client";

// 날짜 칸: 직접 치거나(20010315 · 2001.3.15 · 2001-03-15 모두 됨) 달력 단추로 고른다.
// 브라우저 기본 달력은 연도를 고르려면 끝없이 스크롤해야 해서(2026-12-10 담당자 요청) 연 · 월을 목록에서 바로 고르는 달력을 쓴다.
// 값은 늘 'YYYY-MM-DD' 또는 빈 값. 날짜가 아닌 글을 치고 칸을 벗어나면 원래 값으로 돌아간다.

import { useEffect, useId, useRef, useState } from "react";
import { parseDateInput } from "../_lib/format";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
/** 달력 폭(px) */
const POP_WIDTH = 264;
const EDGE = 8;

function todayText(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

/** 고를 수 있는 연도: 2000년(접수 자료의 가장 이른 해, parseDateInput 과 같게) ~ 내년 */
function yearRange(): number[] {
  const last = Number(todayText().slice(0, 4)) + 1;
  return Array.from({ length: last - 2000 + 1 }, (_, i) => last - i);
}

export function CalendarIcon({ className = "size-[16px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
      <path d="M3 8.5h14M7 2.5v4M13 2.5v4" strokeLinecap="round" />
    </svg>
  );
}

/** 칸 아래에 뜨는 달력. 연 · 월은 목록에서 고르고, ‹ › 로 한 달씩 옮긴다 */
export function CalendarPopover({ value, onPick, onClose, label }: { value: string; onPick: (date: string) => void; onClose: () => void; label: string }) {
  const start = value || todayText();
  const [view, setView] = useState({ year: Number(start.slice(0, 4)), month: Number(start.slice(5, 7)) });
  const [left, setLeft] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const today = todayText();

  // 화면 밖으로 나가지 않게 옆으로 민다
  useEffect(() => {
    const rect = box.current?.parentElement?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(POP_WIDTH, window.innerWidth - EDGE * 2);
    setLeft(Math.max(EDGE - rect.left, Math.min(0, window.innerWidth - EDGE - width - rect.left)));
  }, []);

  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (!box.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [onClose]);

  const move = (by: number) => {
    const index = view.year * 12 + (view.month - 1) + by;
    const year = Math.floor(index / 12);
    if (year < 2000 || year > yearRange()[0]) return;
    setView({ year, month: (index % 12) + 1 });
  };

  const first = new Date(Date.UTC(view.year, view.month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(view.year, view.month, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const iso = (day: number) => `${view.year}-${String(view.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const select = "h-8 cursor-pointer rounded-md border border-line bg-white px-1.5 text-[13px] font-bold text-ink hover:border-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky";
  const arrow = "flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-brand-sky-pale hover:text-brand-navy";

  return (
    <div
      ref={box}
      role="dialog"
      aria-label={`${label} 달력`}
      style={{ left, width: `min(${POP_WIDTH}px, calc(100vw - ${EDGE * 2}px))` }}
      className="absolute top-full z-40 mt-1 rounded-xl border border-line bg-white p-2.5 text-[13px] font-normal shadow-[0_8px_24px_rgba(20,40,80,0.16)]"
      onKeyDown={(e) => {
        // Esc 는 달력만 닫는다(바깥 메뉴까지 닫히지 않게)
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-center justify-between gap-1">
        <button type="button" aria-label="이전 달" className={arrow} onClick={() => move(-1)}>
          ‹
        </button>
        <div className="flex items-center gap-1">
          <select aria-label="연도" className={select} value={view.year} onChange={(e) => setView({ ...view, year: Number(e.target.value) })}>
            {yearRange().map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </select>
          <select aria-label="월" className={select} value={view.month} onChange={(e) => setView({ ...view, month: Number(e.target.value) })}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {m}월
              </option>
            ))}
          </select>
        </div>
        <button type="button" aria-label="다음 달" className={arrow} onClick={() => move(1)}>
          ›
        </button>
      </div>

      <div className="mt-2 grid grid-cols-7 text-center text-[11.5px] font-semibold text-faint">
        {WEEK.map((w, i) => (
          <span key={w} className={i === 0 ? "text-[#d0505a]" : ""}>
            {w}
          </span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-0.5">
        {cells.map((day, i) =>
          day === null ? (
            <span key={`b${i}`} />
          ) : (
            <button
              key={day}
              type="button"
              aria-label={`${view.year}년 ${view.month}월 ${day}일`}
              aria-pressed={iso(day) === value}
              className={`h-8 cursor-pointer rounded-md text-[13px] tabular-nums ${
                iso(day) === value
                  ? "bg-brand-navy font-bold text-white"
                  : `hover:bg-brand-sky-pale hover:text-brand-navy ${iso(day) === today ? "font-bold text-brand-navy ring-1 ring-brand-sky ring-inset" : i % 7 === 0 ? "text-[#d0505a]" : "text-ink"}`
              }`}
              onClick={() => onPick(iso(day))}
            >
              {day}
            </button>
          ),
        )}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-line-soft pt-2 text-[12.5px]">
        <button type="button" className="cursor-pointer rounded-md px-2 py-1 font-semibold text-muted hover:bg-brand-sky-pale hover:text-brand-navy" onClick={() => onPick("")}>
          지우기
        </button>
        <button type="button" className="cursor-pointer rounded-md px-2 py-1 font-semibold text-brand-navy hover:bg-brand-sky-pale" onClick={() => onPick(today)}>
          오늘
        </button>
      </div>
    </div>
  );
}

/**
 * 날짜 칸(직접 입력 + 달력 단추). className 은 칸 테두리 · 높이 · 글자 크기(바깥 상자에 붙는다).
 */
export function DateInput({ value, onChange, label, className = "" }: { value: string; onChange: (value: string) => void; label: string; className?: string }) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const id = useId();

  // 바깥에서 값이 바뀌면(초기화 · 기간 단추 등) 칸 글자도 맞춘다
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value);
  }

  return (
    <span className={`relative inline-flex items-center ${className}`}>
      <input
        id={id}
        aria-label={label}
        className="h-full w-full min-w-0 bg-transparent text-inherit outline-none placeholder:font-normal placeholder:text-faint"
        placeholder="연도-월-일"
        inputMode="numeric"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const date = parseDateInput(e.target.value);
          if (date && e.target.value.replace(/\D/g, "").length >= 8) onChange(date);
          if (!e.target.value.trim()) onChange("");
        }}
        onBlur={() => {
          const date = parseDateInput(text);
          if (date) {
            setText(date);
            if (date !== value) onChange(date);
          } else setText(value);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && e.altKey) setOpen(true);
        }}
      />
      <button
        type="button"
        aria-label={`${label} 달력에서 고르기`}
        aria-expanded={open}
        title="달력에서 고르기"
        className="-mr-1 ml-0.5 flex size-6 flex-none cursor-pointer items-center justify-center rounded-md text-muted hover:bg-brand-sky-pale hover:text-brand-navy"
        onClick={() => setOpen(!open)}
      >
        <CalendarIcon />
      </button>
      {open && (
        <CalendarPopover
          label={label}
          value={value}
          onClose={() => setOpen(false)}
          onPick={(date) => {
            setText(date);
            onChange(date);
            setOpen(false);
          }}
        />
      )}
    </span>
  );
}
