"use client";

// 이름 옆 작은 (i). 마우스를 올리거나 누르면(키보드 Enter·Space 포함) 설명 상자가 뜬다(줄바꿈은 그대로, 길면 상자 안 스크롤). Esc 또는 바깥을 누르면 닫힌다.
// 모양·동작은 "적용 여부" (i)(applies-info.tsx)와 같다. 품목 상세 요약 카드 이름 옆에 쓴다(items-tab.tsx Tile).

import { useEffect, useId, useRef, useState } from "react";
import { popPosition, usePopSide } from "./pop-side";

export function InfoTip({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // 눌러서 연 것(마우스가 나가도 열려 있음)
  const box = useRef<HTMLSpanElement>(null);
  const pop = usePopSide(box, 220); // (i) 오른쪽 옆, 자리가 모자라면 왼쪽 옆(휴대폰 폭은 아래)
  const id = useId();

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

  return (
    <span
      ref={box}
      className="relative inline-flex h-[1lh] items-center align-top"
      onMouseEnter={() => {
        pop.measure();
        setOpen(true);
      }}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={`${label} 설명`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const next = !(open && pinned);
          if (next) pop.measure();
          setOpen(next);
          setPinned(next);
        }}
        className="ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-faint text-tag leading-none font-bold text-ink hover:border-brand-navy hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        <span aria-hidden className="flex flex-col items-center gap-px">
          <span className="block h-[2px] w-[2px] rounded-full bg-current" />
          <span className="block h-[5px] w-[2px] rounded-[1px] bg-current" />
        </span>
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className={`absolute z-20 block max-h-[280px] w-[220px] overflow-y-auto whitespace-pre-line ${popPosition(pop.side)} rounded-lg border border-line bg-white p-2.5 text-left text-body font-normal text-ink shadow-md`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
