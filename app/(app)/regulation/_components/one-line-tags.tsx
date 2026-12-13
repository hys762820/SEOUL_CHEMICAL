"use client";

// 요약 카드의 태그를 한 줄에 들어가는 만큼만 보이고 나머지는 "+N"으로(2026-12-12, 카드 높이 낮추기). 누르면 그 자리에서 모두 펼치고 "접기".
// 카드 폭이 바뀌면 다시 잰다. 재기 전(서버 그림)에는 한 줄 높이로 잘라 두어 카드 높이가 들썩이지 않는다.

import { useEffect, useRef, useState, type ReactNode } from "react";

const GAP = 4; // gap-1
const TOGGLE_WIDTH = 40; // "+N" 단추 자리

export function OneLineTags({ tags, className, label }: { tags: ReactNode[]; className: string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const widths = [...el.querySelectorAll<HTMLElement>("[data-tag]")].map((t) => t.scrollWidth);
      const room = el.clientWidth;
      const total = widths.reduce((sum, w) => sum + w + GAP, -GAP);
      if (total <= room) return setFit(widths.length);
      let used = TOGGLE_WIDTH;
      let n = 0;
      while (n < widths.length && used + GAP + widths[n] <= room) used += GAP + widths[n++];
      setFit(Math.max(1, n)); // 첫 태그는 늘 보인다(넘치면 "…")
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [tags.length]);

  const rest = fit == null ? 0 : tags.length - fit;
  return (
    <div ref={box} className={`relative flex min-w-0 flex-1 gap-1 ${open ? "flex-wrap" : "h-[1.5em] overflow-hidden"}`}>
      {tags.map((t, i) => {
        const hidden = !open && fit != null && i >= fit;
        return (
          // 숨은 태그도 폭을 재야 해서 지우지 않고 안 보이게만 둔다(키보드로도 가지 않는다)
          <span key={i} data-tag className={hidden ? "invisible absolute whitespace-nowrap" : `whitespace-nowrap ${fit === 1 && !open ? "min-w-0 overflow-hidden text-ellipsis" : "shrink-0"}`}>
            {t}
          </span>
        );
      })}
      {rest > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? `${label} 접기` : `${label} ${rest}개 더 보기`}
          className={`${className} shrink-0 hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`}
        >
          {open ? "접기" : `+${rest}`}
        </button>
      )}
    </div>
  );
}
