"use client";

// 왼쪽 표 + 오른쪽 상세 두 상자의 높이와 한 쪽 줄 수(2026-12-05). master-detail.tsx 와 품목 탭(items-tab.tsx)이 같이 쓴다.
// - 넓은 화면(md 이상): 상자 높이 = 상자 맨 위부터 브라우저 창 아래 끝까지(아래 여백 24px), 최소 640px(창이 작으면 화면 전체가 조금 스크롤됨). 두 상자 같은 높이(CSS 값 --md-h).
//   오른쪽 상세가 더 길면 오른쪽 상자 안에서만 스크롤한다(다른 줄을 고르면 상자를 새로 그려 맨 위).
//   한 쪽 줄 수 = (상자 높이 − 머리줄 − 쪽 넘김 줄 − 머리줄 위 칩 줄) ÷ 한 줄 높이(그려진 줄 중 가장 높은 것), 소수점 버림, 5~50.
//   지금 주소의 ?size= 와 다르면 주소를 바꿔(?size=N) 서버가 그 수만큼 읽게 한다. 주소로 고른 줄(없으면 지금 보던 첫 줄)이 들어 있는 쪽으로 맞춘다.
//   처음 그릴 때와 창 크기를 바꿀 때만 다시 잰다(줄을 고르거나 상세가 바뀔 때는 재지 않아 목록이 들썩이지 않는다).
//   줄 수를 바꾼 그림에서 쪽 넘김이 상자 밖으로 밀렸으면(쪽 번호가 늘어 두 줄로 접힘) 한 줄 줄인다.
// - 좁은 화면: 높이 고정 없이 10줄(?size= 가 있으면 지운다).
// 상자 안 표시: 왼쪽 상자 data-list-box, 머리줄 data-list-head, 칩 줄 data-list-above, 쪽 넘김 줄 data-list-foot, 줄 a[data-row].

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DEFAULT_SIZE, MAX_SIZE, MIN_SIZE } from "./view";

const BOTTOM_GAP = 24;
const MIN_HEIGHT = 640;
/** 쪽 넘김 줄이 아직 없을 때(목록이 비어 있음) 쓸 높이 */
const FOOT_GUESS = 57;

/**
 * anchor: 줄 수가 바뀔 때 놓치지 않을 줄의 전체 순번(0부터). 주소로 고른 줄(?sel=, 품목 탭 ?item=)이 있으면 그 줄, 없으면 지금 쪽 첫 줄.
 */
export function FitFrame({
  children,
  className,
  size,
  page,
  anchor,
}: {
  children: ReactNode;
  className: string;
  size: number;
  page: number;
  anchor?: number;
}) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  // 효과 안에서 최신 값을 쓰려고(효과는 처음 한 번만 건다)
  const now = useRef({ size, page, anchor });
  useEffect(() => {
    now.current = { size, page, anchor };
  }, [size, page, anchor]);

  /** 줄 수를 바꿔 주소를 고친다(첫 효과에서 만들어 두고 넘침 고치기에서도 쓴다) */
  const goRef = useRef<(next: number) => void>(() => {});

  useEffect(() => {
    const go = (next: number) => {
      const { size: cur, page: curPage, anchor: keep } = now.current;
      if (next === cur) return;
      const first = keep ?? (curPage - 1) * cur; // 고른 줄, 없으면 지금 보던 첫 줄
      const nextPage = Math.floor(first / next) + 1;
      const url = new URL(window.location.href);
      if (next === DEFAULT_SIZE) url.searchParams.delete("size");
      else url.searchParams.set("size", String(next));
      if (nextPage > 1) url.searchParams.set("page", String(nextPage));
      else url.searchParams.delete("page");
      now.current = { size: next, page: nextPage, anchor: keep }; // 주소가 바뀌는 동안 다시 부르지 않게
      router.replace(`${url.pathname}${url.search}`, { scroll: false });
    };
    const measure = () => {
      const el = box.current;
      if (!el) return;
      if (!window.matchMedia("(min-width: 768px)").matches) {
        setHeight(null);
        go(DEFAULT_SIZE); // 좁은 화면은 10줄
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      const h = Math.max(MIN_HEIGHT, Math.floor(window.innerHeight - top - BOTTOM_GAP));
      setHeight(h);
      const list = el.querySelector<HTMLElement>("[data-list-box]");
      // 꽉 찬 쪽은 줄이 조금 늘어나 있어(master-detail.tsx fitList), 잠깐 풀고 원래 높이를 잰다
      const fit = el.querySelector<HTMLElement>("[data-fit-list]");
      if (fit) fit.style.minHeight = "0";
      const rows = [...el.querySelectorAll<HTMLElement>("a[data-row]")].map((a) => (a.closest("li") ?? a).getBoundingClientRect().height);
      if (fit) fit.style.minHeight = "";
      if (!list || rows.length === 0) return;
      const part = (sel: string, guess = 0) => list.querySelector<HTMLElement>(sel)?.getBoundingClientRect().height ?? guess;
      const border = 2; // 위아래 테두리 1px 씩
      const room = h - border - part("[data-list-head]") - part("[data-list-above]") - part("[data-list-foot]", FOOT_GUESS);
      const rowH = Math.max(...rows);
      go(Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.floor(room / rowH))));
    };
    goRef.current = go;
    measure();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(measure, 200);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [router]);

  // 줄 수를 바꾼 뒤 한 번 확인: 쪽 넘김이 상자 밖으로 밀렸으면(쪽 번호가 늘어 쪽 넘김 줄이 두 줄로 접힌 경우 등) 한 줄 줄인다.
  // 줄 수·쪽이 바뀐 그림에서만 돈다(줄을 고를 때는 돌지 않아 목록이 들썩이지 않는다). 줄이기만 하므로 되풀이되지 않는다.
  useEffect(() => {
    const el = box.current;
    if (!el || height == null || !window.matchMedia("(min-width: 768px)").matches) return;
    const list = el.querySelector<HTMLElement>("[data-list-box]");
    const foot = list?.querySelector<HTMLElement>("[data-list-foot]");
    if (!list || !foot || size <= MIN_SIZE) return;
    // 줄 수를 바꾸는 주소 이동이 아직 끝나지 않았으면(이 그림은 바꾸기 전 줄 수) 기다린다. 끼어들면 그 이동을 덮어쓴다
    if (now.current.size !== size) return;
    if (foot.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom + 1) goRef.current(size - 1);
  }, [size, page, height]);

  return (
    <div ref={box} className={className} style={height ? ({ "--md-h": `${height}px` } as React.CSSProperties) : undefined}>
      {children}
    </div>
  );
}
