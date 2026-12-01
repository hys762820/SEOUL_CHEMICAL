"use client";

// 바뀐 내역 표 머리줄의 칸 이름 단추. 누르면(키보드 Enter·Space 포함) 작은 선택 상자가 열리고, 고르면 그 주소로 간다(Link).
// Esc 또는 바깥을 누르면 닫힌다. 걸려 있으면 칸 이름을 굵게(고른 값은 표 위 조건 칩에 보인다). 새 패키지 없음.
// 고를 값과 주소는 서버(changes-tab.tsx)가 만들어 넘긴다.

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

export type MenuOption = { label: string; href: string; selected: boolean };

export function HeaderMenu({
  label,
  current,
  options,
  align = "left",
}: {
  label: string; // 칸 이름
  current: string | null; // 걸린 값(없으면 null)
  options: MenuOption[];
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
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
    <span ref={box} className="relative inline-block">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${label} 거르기${current ? ` (지금: ${current})` : ""}`}
        onClick={() => setOpen((v) => !v)}
        title={current ? `${label}: ${current}` : undefined}
        className={`inline-flex items-center gap-0.5 rounded px-0.5 whitespace-nowrap hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky ${
          current ? "font-extrabold text-brand-navy" : ""
        }`}
      >
        {label}
        {/* 고른 값은 표 위 조건 칩에 보인다(좁은 칸에서 줄이 깨지지 않게 여기서는 굵게만) */}
        <span aria-hidden className="text-[10px]">
          ▾
        </span>
      </button>
      {open && (
        <span
          id={id}
          role="menu"
          className={`absolute top-6 z-30 block min-w-[150px] rounded-lg border border-line bg-white py-1 text-[12.5px] font-normal text-ink shadow-md ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {options.map((o) => (
            <Link
              key={o.label}
              href={o.href}
              role="menuitemradio"
              aria-checked={o.selected}
              onClick={() => setOpen(false)}
              className={`block px-3 py-1 whitespace-nowrap hover:bg-canvas ${o.selected ? "font-bold text-brand-navy" : ""}`}
            >
              {o.selected ? "✓ " : ""}
              {o.label}
            </Link>
          ))}
        </span>
      )}
    </span>
  );
}
