"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Item = { id: number; name: string; href: string; /** 주면 목록의 품목 이름 옆에 보여 준다. */ count?: number };

/**
 * 품목 하나 고르기(단가 추세, 업체 상세). 단추를 누르면 품목 목록이 열리고, 품목을 누르면 바로 바뀐다.
 * 단추 모양은 품목 여러 개 고르기(item-picker)와 같고, 체크 상자와 '적용'이 없다.
 * 주소는 화면(page.tsx)이 만들어 넘긴다.
 */
export function ItemSelect({ items, selectedId }: { items: Item[]; selectedId: number | undefined }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const label = items.find((item) => item.id === selectedId)?.name ?? "품목 없음";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12.5px] font-semibold text-faint">품목</span>
      <div ref={box} className="relative">
        <button
          ref={button}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-8 min-w-[170px] items-center justify-between gap-3 rounded-md border border-line bg-white px-2.5 text-[13px] font-bold text-ink"
        >
          {label}
          <span aria-hidden className="text-[10px] text-faint">
            ▼
          </span>
        </button>
        {open && (
          <ul className="absolute top-9 left-0 z-20 max-h-[290px] w-[280px] max-w-[86vw] overflow-auto rounded-lg border border-line bg-white p-2 shadow-lg">
            {items.map((item) => {
              const current = item.id === selectedId;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    scroll={false}
                    prefetch={false}
                    aria-current={current ? "true" : undefined}
                    onClick={() => setOpen(false)}
                    className={`flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-[13.5px] ${current ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"}`}
                  >
                    {item.name}
                    {item.count !== undefined && <span className={`text-[12.5px] font-semibold ${current ? "text-brand-navy" : "text-faint"}`}>{item.count.toLocaleString("ko-KR")}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
