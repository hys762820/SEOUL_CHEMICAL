"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** 창 스크롤로 위에 붙었을 때의 위치(px). className 의 top-[76px] 과 같게 둔다. */
const STICK_TOP = 76;
/** 창 아래와 패널 끝 사이의 여백(px) */
const BOTTOM_GAP = 24;

/**
 * 창 안에 끝이 들어오도록 높이를 '창 높이 − 지금 위치 − 여백'으로 맞추는 옆 패널.
 * 패널 위에 제목과 수집 줄이 있어 처음에는 STICK_TOP 보다 아래에서 시작한다. 높이를 고정값으로 두면 그만큼 끝이 창 밖으로 나가
 * 안쪽 스크롤을 끝까지 내려도 마지막 줄이 가려진다. 창을 내려 위에 붙으면 다시 늘어난다.
 * className 의 높이(h-[calc(...)])는 스크립트가 돌기 전 첫 화면에 쓰인다.
 */
export function FitHeightAside({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const fit = () => {
      frame = 0;
      // 좁은 화면에서는 패널이 숨겨져 있다(display: none). 이때는 건드리지 않는다.
      if (element.offsetParent === null) return;
      const top = Math.max(element.getBoundingClientRect().top, STICK_TOP);
      element.style.height = `${Math.max(window.innerHeight - top - BOTTOM_GAP, 240)}px`;
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(fit);
    };
    fit();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <aside ref={ref} aria-label={label} className={className}>
      {children}
    </aside>
  );
}
