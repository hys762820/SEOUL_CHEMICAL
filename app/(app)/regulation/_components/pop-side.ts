"use client";

// 규제 화면 (i) 설명 창 위치(2026-12-03): 넓은 화면은 (i) 단추 오른쪽 옆(창 위쪽을 (i)와 같은 높이로), 오른쪽 자리가 모자라면 왼쪽 옆.
// 목록 내용을 아래로 덮지 않게 옆에 띄운다. 휴대폰 폭(md 아래)은 지금처럼 (i) 아래에.
// applies-info.tsx, info-tip.tsx, effective-multi-info.tsx, body-match-info.tsx 가 같이 쓴다.

import { useState, type RefObject } from "react";

export type PopSide = "right" | "left";

/**
 * 창이 열릴 때(마우스를 올리거나 누를 때 measure() 를 부른다) (i) 오른쪽에 width(px)만큼 자리가 있는지 재서 오른쪽/왼쪽을 고른다.
 */
export function usePopSide(anchor: RefObject<HTMLElement | null>, width: number): { side: PopSide; measure: () => void } {
  const [side, setSide] = useState<PopSide>("right");
  const measure = () => {
    const el = anchor.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setSide(window.innerWidth - r.right >= width + 16 ? "right" : "left");
  };
  return { side, measure };
}

/** 창 위치 클래스: 휴대폰 폭은 (i) 아래, 넓은 화면은 옆(위쪽 맞춤) */
export function popPosition(side: PopSide): string {
  return side === "right" ? "top-5 left-0 md:top-[-6px] md:left-full md:ml-2" : "top-5 right-0 md:top-[-6px] md:right-full md:mr-2";
}
