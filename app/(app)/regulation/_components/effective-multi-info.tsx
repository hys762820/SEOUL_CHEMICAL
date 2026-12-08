"use client";

// 해외 규제 탭 시행일 옆 작은 "외" + (i). 마우스를 올리거나 누르면(키보드 Enter·Space 포함) 설명 상자가 뜬다.
// Esc 또는 바깥을 누르면 닫힌다(applies-info.tsx 와 같은 동작). 상자에는 안내 문장과 시행일을 읽은 원문 문장.

import { useEffect, useId, useRef, useState } from "react";
import { popPosition, usePopSide } from "./pop-side";

export function EffectiveMultiInfo({ source, lang }: { source: string | null; lang?: string }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const pop = usePopSide(box, 300); // (i) 오른쪽 옆, 자리가 모자라면 왼쪽 옆(휴대폰 폭은 아래)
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
      className="relative ml-1 inline-flex h-[1lh] items-center align-top"
      onMouseEnter={() => {
        pop.measure();
        setOpen(true);
      }}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
    >
      <span className="text-[11.5px] font-semibold text-brand-navy">외</span>
      <button
        type="button"
        aria-label="시행일이 여러 개인 문서 설명"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const next = !(open && pinned);
          if (next) pop.measure();
          setOpen(next);
          setPinned(next);
        }}
        className="ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-brand-navy text-[10px] leading-none font-bold text-brand-navy hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky"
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
          className={`absolute z-20 block w-[300px] ${popPosition(pop.side)} rounded-lg border border-line bg-white p-2.5 text-left text-[12px] font-normal whitespace-normal text-ink shadow-md`}
        >
          <span className="block">이 문서에는 시행일이 여러 개 있습니다. 가장 빠른 날을 보여 줍니다.</span>
          {source && (
            <span lang={lang} className="mt-1.5 block border-t border-line pt-1.5 break-words text-ink">
              {source}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
