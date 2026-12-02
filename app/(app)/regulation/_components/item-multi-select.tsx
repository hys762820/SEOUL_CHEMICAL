"use client";

// 바뀐 내역 위 "품목" 체크 목록. 단추를 누르면 작은 상자: 맨 위 품목 찾기 칸, 품목마다 체크 칸(번호 순), 아래 [전체 해제] [적용].
// [적용]을 눌러야 주소(?item=19,15,4)가 바뀐다(누를 때마다 다시 불러오지 않게). Esc·바깥을 누르면 바꾼 것 없이 닫힌다.
// 단추 글자: 없으면 "전체 품목", 1개면 "19. 글리세린", 여러 개면 "19. 글리세린 외 2". 키보드: 단추 Enter/Space로 열고, Tab으로 찾기 칸·체크 칸·단추를 오간다.

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { viewHref } from "./view";
import type { ViewState } from "./view";

export function ItemMultiSelect({ view, items }: { view: ViewState; items: { no: number; nameKo: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[]>(view.itemList);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const id = useId();

  const nameOf = (no: number) => items.find((i) => i.no === no)?.nameKo ?? "";
  const label =
    view.itemList.length === 0
      ? "전체 품목"
      : `${view.itemList[0]}. ${nameOf(view.itemList[0])}${view.itemList.length > 1 ? ` 외 ${view.itemList.length - 1}` : ""}`;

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
    <div ref={box} className="relative inline-flex items-center gap-1.5 text-[12.5px] text-muted">
      품목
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
        className={`inline-flex max-w-[240px] items-center gap-1 rounded-md border bg-white px-2 py-1 text-left ${
          view.itemList.length ? "border-brand-navy font-semibold text-brand-navy" : "border-line text-ink"
        }`}
      >
        <span className="truncate">{label}</span>
        <span aria-hidden className="text-[10px]">
          ▾
        </span>
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="품목 고르기"
          className="absolute top-9 right-0 z-30 w-[280px] rounded-lg border border-line bg-white p-2.5 text-[13px] text-ink shadow-md"
        >
          <input
            ref={search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="품목 찾기"
            aria-label="품목 찾기"
            className="mb-2 w-full rounded-md border border-line px-2 py-1 outline-none focus:border-brand-sky"
          />
          <ul className="max-h-[280px] space-y-0.5 overflow-y-auto">
            {shown.map((i) => (
              <li key={i.no}>
                <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-canvas">
                  <input type="checkbox" checked={picked.includes(i.no)} onChange={() => toggle(i.no)} className="accent-brand-navy" />
                  <span className="w-6 text-right text-muted tabular-nums">{i.no}</span>
                  <span className="font-semibold">{i.nameKo}</span>
                </label>
              </li>
            ))}
            {shown.length === 0 && <li className="px-1.5 py-1 text-muted">맞는 품목이 없습니다.</li>}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-line-soft pt-2">
            <button type="button" onClick={() => setPicked([])} className="rounded-md border border-line px-2.5 py-1 font-semibold text-muted hover:text-ink">
              전체 해제
            </button>
            <span className="text-[12px] text-muted">{picked.length ? `${picked.length}개 고름` : "전체 품목"}</span>
            <button type="button" onClick={apply} className="rounded-md bg-brand-navy px-3 py-1 font-semibold text-white hover:bg-brand-navy-hover">
              적용
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
