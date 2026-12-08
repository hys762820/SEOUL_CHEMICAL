"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Option = { label: string; count: number | null; href: string; active: boolean };

/**
 * 검토 상태 고르기. 단추를 누르면 상태 목록이 건수와 함께 열리고, 하나를 누르면 바로 걸러진다.
 * 고른 상태는 단추 글자("투찰대기 2")로 보여 주고, '전체'가 아니면 단추를 색으로 강조한다.
 * 주소는 화면(page.tsx)이 만들어 넘긴다. count 가 null 이면 건수를 보여 주지 않는다.
 */
export function StatusPicker({ options }: { options: Option[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = options.find((option) => option.active) ?? options[0];
  const filtered = current !== options[0];
  const text = (option: Option) => (option.count === null ? option.label : `${option.label} ${option.count}`);

  return (
    <div className="flex items-center gap-2">
      <span className="text-[12.5px] font-semibold text-faint">검토 상태</span>
      <div ref={box} className="relative">
        <button
          ref={button}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={`flex h-8 min-w-[124px] items-center justify-between gap-3 rounded-md border px-2.5 text-[13px] font-bold ${
            filtered ? "border-brand-navy bg-brand-sky-pale text-brand-navy" : "border-line bg-white text-ink"
          }`}
        >
          {text(current)}
          <span aria-hidden className="text-[10px] text-faint">
            ▼
          </span>
        </button>
        {open && (
          <ul className="absolute top-9 left-0 z-20 w-[180px] rounded-lg border border-line bg-white p-1 shadow-lg">
            {options.map((option) => (
              <li key={option.label}>
                <Link
                  href={option.href}
                  scroll={false}
                  prefetch={false}
                  aria-current={option.active ? "true" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex items-center justify-between gap-4 rounded-md px-2.5 py-1.5 text-[13.5px] ${
                    option.active ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"
                  }`}
                >
                  {option.label}
                  {option.count !== null && <span className={`text-[12.5px] font-semibold ${option.active ? "text-brand-navy" : "text-faint"}`}>{option.count}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
