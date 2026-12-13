"use client";

// 뉴스 기사 표 머리줄의 거르기·정렬 메뉴 (2026-12-11 UI 세부 뉴스 3: 나라·구분 거르기와 날짜 정렬을 머리줄로).
// 모양·동작은 규제 탭 표 머리줄 메뉴(regulation/_components/header-menu.tsx)와 같게 하되, 다른 메뉴 폴더 파일은 불러 쓰지 않고 여기에 따로 둔다.
//   - 칸 이름 + ▼. 누르면(키보드 Enter·Space 포함) 아래로 작은 선택 상자가 열린다. Esc 또는 바깥을 누르면 닫힌다.
//   - 기본값이 아닌 값을 고르면 칸 이름 자리에 고른 값을 굵게·하늘색으로 보인다(예: "미국 ▼", "오래된 순 ▼").
//   - 주소를 바꾸지 않고 화면 상태만 바꾼다(onChange). 새 패키지 없음.

import { FILTER_PANEL } from "@/lib/shared/filter-style";
import { useEffect, useId, useRef, useState } from "react";

export type HeadOption = { value: string; label: string; count?: number };

export function HeadMenu({
  label,
  value,
  defaultValue,
  options,
  onChange,
  align = "left",
  sort = false,
}: {
  /** 칸 이름 (나라 · 구분 · 날짜) */
  label: string;
  value: string;
  /** 기본값(전체 · 최신 순). 이 값이면 칸 이름을 그대로 보인다 */
  defaultValue: string;
  options: HeadOption[];
  onChange: (value: string) => void;
  align?: "left" | "right";
  /** 정렬 메뉴면 화면 읽기 이름이 "정렬 바꾸기" */
  sort?: boolean;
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

  const chosen = value !== defaultValue ? (options.find((o) => o.value === value)?.label ?? value) : null;

  return (
    <span ref={box} className="relative inline-block max-w-full">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={sort ? `${label} (정렬 바꾸기${chosen ? `, 지금: ${chosen}` : ""})` : `${label} 거르기${chosen ? ` (지금: ${chosen})` : ""}`}
        title={chosen ? `${label}: ${chosen}` : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex max-w-full cursor-pointer items-center gap-1 rounded whitespace-nowrap hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky ${
          chosen ? "font-bold text-[#1c6f99]" : ""
        }`}
      >
        <span className="truncate">{chosen ?? label}</span>
        <span aria-hidden className="text-[9px] leading-none">
          ▼
        </span>
      </button>
      {open && (
        <span
          id={id}
          role="menu"
          className={`absolute top-6 z-30 block max-h-[60vh] min-w-[150px] overflow-y-auto py-1 text-body font-normal text-ink ${FILTER_PANEL} ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="menuitemradio"
              aria-checked={o.value === value}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
                button.current?.focus();
              }}
              className={`flex w-full cursor-pointer items-center gap-3 px-3 py-1 text-left whitespace-nowrap hover:bg-canvas ${
                o.value === value ? "font-bold text-brand-navy" : ""
              }`}
            >
              <span className="flex-1">
                {o.value === value ? "✓ " : ""}
                {o.label}
              </span>
              {o.count !== undefined && <span className="text-sub font-normal text-faint tabular-nums">{o.count}</span>}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
