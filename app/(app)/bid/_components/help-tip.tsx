"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** 오른쪽 옆에 띄울지 고를 때 잡는 상자 너비(px). 상자는 문장 길이에 맞춰 넓어지므로 넉넉히 잡는다. */
const WIDTH = 400;

/**
 * 동그라미 안 (i). 마우스를 올리거나 누르면(키보드 Enter·Space 포함) 설명 상자가 뜨고, 누른 것은 마우스가 나가도 열려 있다.
 * Esc 또는 바깥을 누르면 닫힌다. 단추·상자 모양과 위치는 규제 화면의 (i)(regulation/_components/info-tip.tsx)와 같게 맞췄고, 너비만 문장 길이에 맞춰 문장 하나가 한 줄에 들어가게 했다:
 * 넓은 화면은 (i) 오른쪽 옆(자리가 모자라면 왼쪽 옆)에 위쪽을 맞춰 띄우고, 휴대폰 폭은 (i) 아래에 띄운다.
 * 규제 분야의 화면 조각은 가져다 쓰지 않는 규칙이라 입찰 폴더에 따로 둔다.
 */
export function HelpTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [side, setSide] = useState<"right" | "left">("right");
  const box = useRef<HTMLSpanElement>(null);
  const id = useId();

  const measure = () => {
    const rect = box.current?.getBoundingClientRect();
    if (rect) setSide(window.innerWidth - rect.right >= WIDTH + 16 ? "right" : "left");
  };

  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
      setPinned(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onDown = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const position = side === "right" ? "top-5 left-0 md:top-[-6px] md:left-full md:ml-2" : "top-5 right-0 md:top-[-6px] md:right-full md:mr-2";

  return (
    <span
      ref={box}
      className="relative inline-flex h-[1lh] items-center align-top"
      onMouseEnter={() => {
        measure();
        setOpen(true);
      }}
      onMouseLeave={() => !pinned && setOpen(false)}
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
        className="ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-faint text-[10px] leading-none font-bold text-ink hover:border-brand-navy hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        <span aria-hidden className="flex flex-col items-center gap-px">
          <span className="block h-[2px] w-[2px] rounded-full bg-current" />
          <span className="block h-[5px] w-[2px] rounded-[1px] bg-current" />
        </span>
      </button>
      {open && (
        <span id={id} role="tooltip" className={`absolute z-20 block w-max max-w-[min(420px,90vw)] ${position} rounded-lg border border-line bg-white p-2.5 text-left text-[12px] font-normal text-ink shadow-md`}>
          {children}
        </span>
      )}
    </span>
  );
}
