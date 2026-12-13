"use client";

// 목록 위 작은 메뉴 줄의 거르기·정렬 단추(2026-12-03 머리줄을 없애고 옮김, 전에는 변경 내역 표 머리줄의 칸 이름 단추). 누르면(키보드 Enter·Space 포함) 작은 선택 상자가 열리고, 고르면 그 주소로 간다(Link).
// Esc 또는 바깥을 누르면 닫힌다. 걸려 있으면 칸 이름을 굵게(고른 값은 표 위 조건 칩에 보인다). 새 패키지 없음.
// 고를 값과 주소는 서버(changes-tab.tsx, overseas-tab.tsx)가 만들어 넘긴다.
// multi: 여러 개 고르기(해외 규제 탭 나라·관련 품목). 항목마다 그 값을 넣고 빼는 주소이고, 눌러도 상자가 닫히지 않는다(✓가 바뀐다).
// 항목이 많으면 상자 안에서 세로로 스크롤한다.

import { FILTER_PANEL } from "@/lib/shared/filter-style";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

export type MenuOption = { label: string; href: string; selected: boolean };

export function HeaderMenu({
  label,
  current,
  options,
  align = "left",
  multi = false,
  sort = false,
  head = false,
  keepTextColor = false,
  children,
}: {
  label: string; // 칸 이름
  current: string | null; // 걸린 값(없으면 null)
  options: MenuOption[];
  align?: "left" | "right";
  multi?: boolean;
  sort?: boolean; // 정렬 메뉴("정렬: 최신 순 ▾", 목록 위 오른쪽). 화면 읽기 이름이 "바꾸기"
  /**
   * 왼쪽 표 머리줄 거르기(2026-12-05): 상자 없이 머리줄 글자 + 작은 ▼. 걸려 있으면 고른 값을 글자로("최근 30일 ▼"), 하늘색 #1c6f99.
   * children: 선택 상자 맨 아래에 붙일 것(날짜 ▼ 의 "기간 설정…" 칸)
   */
  head?: boolean;
  keepTextColor?: boolean; // 선택값 표시 시에도 기본 글자색 유지
  children?: React.ReactNode;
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
    <span ref={box} className={`relative inline-block ${head ? "max-w-full align-top" : ""}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={sort ? `${label} (정렬 바꾸기)` : `${label} 거르기${current ? ` (지금: ${current})` : ""}`}
        onClick={() => setOpen((v) => !v)}
        title={current ? (current.startsWith(label) ? current : `${label}: ${current}`) : undefined}
        className={
          head
            ? `inline-flex max-w-full items-center gap-1 rounded whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-sky ${current && !keepTextColor ? "text-[#1c6f99]" : "text-muted"}`
            : `inline-flex items-center gap-0.5 rounded px-0.5 whitespace-nowrap hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky ${
                current ? "font-bold text-brand-navy" : ""
              }`
        }
      >
        {head ? <span className="truncate">{current ?? label}</span> : label}
        {/* 머리줄 거르기가 아니면 고른 값은 표 위 조건 칩에 보인다(좁은 칸에서 줄이 깨지지 않게 여기서는 굵게만) */}
        <span aria-hidden className={head ? "text-tag" : "text-tag"}>
          {head ? "▼" : "▾"}
        </span>
      </button>
      {open && (
        <span
          id={id}
          role="menu"
          className={`absolute top-6 z-30 block max-h-[70vh] min-w-[150px] overflow-y-auto py-1 text-body font-normal text-ink ${FILTER_PANEL} ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {options.map((o) => (
            <Link
              key={o.label}
              href={o.href}
              role={multi ? "menuitemcheckbox" : "menuitemradio"}
              aria-checked={o.selected}
              scroll={multi ? false : undefined}
              onClick={() => {
                if (!multi) setOpen(false);
              }}
              className={`block px-3 py-1 whitespace-nowrap hover:bg-canvas ${o.selected ? "font-bold text-brand-navy" : ""}`}
            >
              {o.selected ? "✓ " : ""}
              {o.label}
            </Link>
          ))}
          {children}
        </span>
      )}
    </span>
  );
}
