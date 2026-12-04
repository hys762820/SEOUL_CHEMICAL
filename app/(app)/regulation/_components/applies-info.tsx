"use client";

// "적용 여부" 칸 이름 옆 (i). 마우스를 올리거나 누르면(키보드 Enter·Space 포함) 작은 설명 상자가 뜬다.
// Esc 또는 바깥을 누르면 닫힌다. 설명 문장은 applicability.ts APPLIES_MEANING(화면에서 쓰던 뜻) 그대로.

import { useEffect, useId, useRef, useState } from "react";
import { popPosition, usePopSide } from "./pop-side";
import { APPLIES_MEANING } from "../_lib/applicability";
import type { Applies } from "../_lib/applicability";
import { AppliesBadge } from "./applies-badge";

const ORDER: Applies[] = ["항상", "확인 필요", "공통 적용", "용도에 따라", "해당 없음(다른 물질)"];

export function AppliesInfo() {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // 눌러서 연 것(마우스가 나가도 열려 있음)
  const box = useRef<HTMLSpanElement>(null);
  const pop = usePopSide(box, 330); // (i) 오른쪽 옆, 자리가 모자라면 왼쪽 옆(휴대폰 폭은 아래)
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setPinned(false);
      }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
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
        aria-label="적용 여부 설명"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const next = !(open && pinned);
          if (next) pop.measure();
          setOpen(next);
          setPinned(next);
        }}
        className="ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-faint text-[10px] leading-none font-bold text-ink hover:border-brand-navy hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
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
          className={`absolute z-20 block w-[330px] ${popPosition(pop.side)} rounded-lg border border-line bg-white p-2.5 text-left text-[12px] font-normal text-ink shadow-md`}
        >
          <span className="mb-1 block font-bold text-ink">적용 여부</span>
          {ORDER.map((a) => (
            <span key={a} className="flex items-start gap-1.5 py-0.5">
              <span className="w-[118px] shrink-0">
                <AppliesBadge applies={a} />
              </span>
              <span className="text-ink">{APPLIES_MEANING[a]}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
