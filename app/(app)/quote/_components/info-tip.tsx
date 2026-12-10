"use client";

// 제목 옆 작은 (i)(옅은 회색, 올리거나 열면 진해진다). 마우스를 올리거나 누르면(키보드 Enter · Space 포함) 설명 상자가 뜬다. Esc 또는 바깥을 누르면 닫힌다.
// 상자는 (i) 오른쪽 옆에 (i) 높이 가운데로 뜬다(2026-12-10 담당자 요청). 오른쪽 자리가 모자라면(휴대폰 폭) (i) 아래에 화면 안(양옆 16px)으로 밀어 넣어 뜬다.

import { useEffect, useId, useRef, useState } from "react";

const WIDTH = 400;
/** 화면 가장자리와 띄울 거리 */
const EDGE = 16;
/** (i)와 상자 사이(마우스가 지나가도 닫히지 않게 투명한 여백으로 둔다) */
const GAP = 8;

export function InfoTip({ label, lead, lines }: { label: string; /** 맨 위 요약 한 줄(점 없이, 조금 진하게) */ lead?: string; lines: string[] }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false); // 눌러서 연 것(마우스가 나가도 열려 있음)
  const [pos, setPos] = useState<{ side: boolean; left: number; width: number }>({ side: true, left: 0, width: WIDTH });
  const box = useRef<HTMLSpanElement>(null);
  const id = useId();

  const measure = () => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    // 오른쪽 옆에 들어가면 옆에
    if (rect.right + GAP + WIDTH <= window.innerWidth - EDGE) return setPos({ side: true, left: 0, width: WIDTH });
    const width = Math.min(WIDTH, window.innerWidth - EDGE * 2);
    // 아래에: (i) 기준 왼쪽 위치. 오른쪽이 넘치면 왼쪽으로, 그래도 왼쪽이 넘치면 가장자리에 붙인다
    const left = Math.max(EDGE - rect.left, Math.min(0, window.innerWidth - EDGE - width - rect.left));
    setPos({ side: false, left, width });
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
      className="relative inline-flex items-center"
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
        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#eef2f8] hover:text-muted focus-visible:outline-2 focus-visible:outline-brand-sky ${open ? "bg-[#eef2f8] text-muted" : "text-[#b4bccb]"}`}
      >
        <svg aria-hidden viewBox="0 0 16 16" width="15" height="15" fill="none">
          <circle cx="8" cy="8" r="6.6" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="8" cy="5.1" r="0.85" fill="currentColor" />
          <path d="M8 7.4v3.9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          style={
            pos.side
              ? { left: "100%", top: "50%", transform: "translateY(-50%)", paddingLeft: GAP, width: pos.width + GAP }
              : { left: pos.left, top: "100%", paddingTop: 6, width: pos.width }
          }
          className="absolute z-20 block"
        >
          <span className="block rounded-[10px] border border-line bg-white px-3.5 py-3 text-left text-[12.5px] leading-[1.65] font-normal break-keep text-ink shadow-[0_8px_24px_rgba(20,40,80,0.10)]">
          {lead && <span className="mb-1.5 block font-semibold">{lead}</span>}
          {lines.map((line) => (
            <span key={line} className="flex gap-2 [&+&]:mt-1">
              <span aria-hidden className="mt-[0.62em] h-1 w-1 shrink-0 rounded-full bg-[#c3cad6]" />
              <span>{line}</span>
            </span>
          ))}
          </span>
        </span>
      )}
    </span>
  );
}
