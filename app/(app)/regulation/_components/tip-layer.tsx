"use client";

// 규제 화면 (i) 설명 창의 자리(2026-12-13). 브라우저의 맨 위 층(popover)에 띄워, 바깥 상자가 넘친 부분을 자르거나(overflow) 다른 상자가 위에 있어도 가려지지 않는다.
// 넓은 화면은 (i) 오른쪽 옆, 자리가 모자라면 왼쪽 옆. 휴대폰 폭(768px 아래)은 (i) 아래. 어느 쪽이든 화면 밖으로 나가지 않게 당긴다.
// applies-info.tsx, info-tip.tsx, effective-multi-info.tsx, body-match-info.tsx, list-parts.tsx 가 같이 쓴다. 열고 닫기는 부르는 쪽이 한다.

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

const EDGE = 8; // 화면 끝·(i)와의 사이

export function TipLayer({ anchor, id, className, children }: { anchor: RefObject<HTMLElement | null>; id: string; className: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    const from = anchor.current;
    if (!el || !from) return;
    el.showPopover?.();
    const place = () => {
      const a = from.getBoundingClientRect();
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      const clamp = (v: number, size: number, room: number) => Math.max(EDGE, Math.min(v, room - size - EDGE));
      const wide = window.innerWidth >= 768;
      const right = a.right + EDGE;
      const left = wide ? (right + w + EDGE <= window.innerWidth ? right : a.left - EDGE - w) : a.left;
      const below = a.bottom + 4;
      const top = wide ? a.top - 6 : below + h + EDGE <= window.innerHeight ? below : a.top - 4 - h;
      el.style.left = `${clamp(left, w, window.innerWidth)}px`;
      el.style.top = `${clamp(top, h, window.innerHeight)}px`;
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor]);

  return (
    <span
      ref={box}
      id={id}
      role="tooltip"
      popover="manual"
      style={{ position: "fixed", right: "auto", bottom: "auto", margin: 0 }}
      className={`z-50 max-h-[calc(100dvh-16px)] max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border border-line bg-white text-left text-body font-normal text-ink shadow-md ${className}`}
    >
      {children}
    </span>
  );
}
