"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** 위 메뉴(4rem) 아래로 12px 띄워 목록 상자의 윗선이 보이게 한다 */
const TOP_GAP = 76;

/**
 * 쪽 넘기기를 감싸, 쪽이 바뀌면 그 목록을 담은 상자(section)의 맨 위로 화면을 옮긴다.
 * 표 위의 거르기 줄(품목 고르기, 찾기)까지 보이게 하려는 것이다. 업체 상세처럼 좌우 표가 한 상자에 있으면 그 상자(투찰 내역)의 맨 위로 간다.
 * 처음 열 때와 상자 맨 위가 이미 보일 때는 옮기지 않는다.
 */
export function PagerScroll({ page, children }: { page: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const box = ref.current?.closest("section");
    if (!box) return;
    const top = box.getBoundingClientRect().top + window.scrollY - TOP_GAP;
    if (top < window.scrollY) window.scrollTo({ top, behavior: "smooth" });
  }, [page]);
  return <div ref={ref}>{children}</div>;
}
