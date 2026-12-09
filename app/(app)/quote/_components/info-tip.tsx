"use client";

// 문장 끝 작은 (i). 마우스를 올리거나 누르면(키보드 Enter · Space 포함) 설명 상자가 뜬다. Esc 또는 바깥을 누르면 닫힌다.
// 상자는 (i) 아래, (i) 왼쪽 끝에 맞춰 뜨고, 화면 밖으로 나가면(휴대폰 폭) 화면 안(양옆 16px)으로 밀어 넣는다.

import { useEffect, useId, useRef, useState } from "react";

const WIDTH = 300;
/** 화면 가장자리와 띄울 거리 */
const EDGE = 16;

export function InfoTip({ label, lines }: { label: string; lines: string[] }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // 눌러서 연 것(마우스가 나가도 열려 있음)
  const [pos, setPos] = useState({ left: 0, width: WIDTH });
  const box = useRef<HTMLSpanElement>(null);
  const id = useId();

  const measure = () => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(WIDTH, window.innerWidth - EDGE * 2);
    // (i) 기준 왼쪽 위치: 오른쪽이 넘치면 왼쪽으로, 그래도 왼쪽이 넘치면 가장자리에 붙인다
    const left = Math.max(EDGE - rect.left, Math.min(0, window.innerWidth - EDGE - width - rect.left));
    setPos({ left, width });
  };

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
        measure();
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
          if (next) measure();
          setOpen(next);
          setPinned(next);
        }}
        className="ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-faint text-ink hover:border-brand-navy hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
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
          style={{ left: pos.left, width: pos.width }}
          className={`absolute top-full z-20 mt-1 block rounded-lg border border-line bg-white p-3 text-left text-[12.5px] leading-relaxed font-normal break-keep text-ink shadow-md`}
        >
          {lines.map((line) => (
            <span key={line} className="flex gap-1.5">
              <span aria-hidden className="text-faint">
                ·
              </span>
              <span>{line}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
