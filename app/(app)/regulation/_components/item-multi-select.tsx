"use client";

// 목록 머리줄 품목 칸 위 "품목 ▾" 거르기(변경 내역·관련 법령·해외 규제, 2026-12-03 위쪽 "전체 품목 ▾" 상자에서 옮김). 모양은 "구분 ▾"·"발행국 ▾"(header-menu.tsx)와 같다(테두리 상자 없음).
// 맨 위 "전체 품목"을 고르면 거르기가 풀린다. 단추를 누르면 작은 상자: 맨 위 품목 찾기 칸, 품목마다 체크 칸(번호 순), 아래 [전체 해제] [적용].
// [적용]을 눌러야 주소(?item=19,15,4)가 바뀐다(누를 때마다 다시 불러오지 않게). Esc·바깥을 누르면 바꾼 것 없이 닫힌다.
// 단추 글자: 없으면 "품목 ▾", 1개면 "품목: 글리세린 ▾", 여러 개면 "품목: 글리세린 외 2 ▾"(번호 없이, 목록 안 품목 이름도 번호 없이). 고르면 굵은 남색. 키보드: 단추 Enter/Space로 열고, Tab으로 찾기 칸·체크 칸·단추를 오간다.

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { viewHref } from "./view";
import type { ViewState } from "./view";

/** align: 상자가 열리는 쪽(단추 오른쪽 끝에 맞추면 "right", 왼쪽 끝이면 "left") */
export function ItemMultiSelect({
  view,
  items,
  align = "left",
  head = false,
}: {
  view: ViewState;
  items: { no: number; nameKo: string }[];
  align?: "left" | "right";
  /** 왼쪽 표 머리줄(2026-12-05): "품목 ▼", 고르면 "글리세린 ▼"(하늘색 #1c6f99) */
  head?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>(view.itemList);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();

  const nameOf = (no: number) => items.find((i) => i.no === no)?.nameKo ?? "";
  const current =
    view.itemList.length === 0
      ? null
      : `${nameOf(view.itemList[0])}${view.itemList.length > 1 ? ` 외 ${view.itemList.length - 1}` : ""}`; // 번호 없이(2026-12-03)

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const close = () => {
      setOpen(false);
      setPicked(view.itemList); // 바꾼 것 없이 닫기
      setQ("");
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        button.current?.focus();
      }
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
  }, [open, view.itemList]);

  const needle = q.trim().toLowerCase();
  const shown = items
    .slice()
    .sort((a, b) => a.no - b.no)
    .filter((i) => !needle || i.nameKo.toLowerCase().includes(needle) || String(i.no) === needle);
  const toggle = (no: number) => setPicked((cur) => (cur.includes(no) ? cur.filter((x) => x !== no) : [...cur, no]));

  function apply() {
    setOpen(false);
    setQ("");
    router.push(viewHref(view, { itemList: [...picked].sort((a, b) => a - b) }));
  }

  return (
    <div ref={box} className="relative inline-block">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setPicked(view.itemList);
          setOpen((v) => !v);
        }}
        aria-label={`품목 거르기${current ? ` (지금: ${current})` : ""}`}
        title={current ? `품목: ${current}` : undefined}
        className={
          head
            ? `inline-flex max-w-full items-center gap-1 rounded text-left whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-sky ${current ? "text-[#1c6f99]" : "text-ink"}`
            : `inline-flex max-w-full items-center gap-0.5 rounded px-0.5 text-left whitespace-nowrap hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky ${
                current ? "font-extrabold text-brand-navy" : ""
              }`
        }
      >
        <span className="truncate">{head ? (current ?? "품목") : current ? `품목: ${current}` : "품목"}</span>
        <span aria-hidden className={head ? "text-[9px]" : "text-[10px]"}>
          {head ? "▼" : "▾"}
        </span>
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="품목 고르기"
          className={`absolute top-6 ${align === "right" ? "right-0" : "left-0"} z-30 w-[280px] rounded-lg border border-line bg-white p-2.5 text-[13px] font-normal text-ink shadow-md`}
        >
          <input
            ref={search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="품목 찾기"
            aria-label="품목 찾기"
            className="mb-2 w-full rounded-md border border-line px-2 py-1 outline-none focus:border-brand-sky"
          />
          <ul className="relative max-h-[280px] space-y-0.5 overflow-y-auto">
            {/* 맨 위 "전체 품목": 고르면 바로 품목 거르기를 푼다(2026-12-03) */}
            <li>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQ("");
                  router.push(viewHref(view, { itemList: [] }));
                }}
                className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-canvas ${view.itemList.length === 0 ? "font-bold text-brand-navy" : "font-semibold"}`}
              >
                <span aria-hidden className="w-[13px] text-center">{view.itemList.length === 0 ? "✓" : ""}</span>
                전체 품목
              </button>
            </li>
            {shown.map((i) => (
              <li key={i.no}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-canvas">
                  <input type="checkbox" checked={picked.includes(i.no)} onChange={() => toggle(i.no)} className="accent-brand-navy" />
                  <span className="font-semibold">{i.nameKo}</span>
                </label>
              </li>
            ))}
            {shown.length === 0 && <li className="px-1.5 py-1 text-ink">맞는 품목이 없습니다.</li>}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-line-soft pt-2">
            <button type="button" onClick={() => setPicked([])} className="rounded-md border border-line px-2.5 py-1 font-semibold text-ink">
              전체 해제
            </button>
            <span className="text-[12px] text-ink">{picked.length ? `${picked.length}개 고름` : "전체 품목"}</span>
            <button type="button" onClick={apply} className="rounded-md bg-brand-navy px-3 py-1 font-semibold text-white hover:bg-brand-navy-hover">
              적용
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
