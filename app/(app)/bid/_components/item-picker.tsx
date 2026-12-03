"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { id: number; name: string };

/**
 * 품목 여러 개 고르기. 단추를 누르면 체크 상자 목록이 열리고, '적용'을 눌러야 목록이 바뀐다.
 * baseQuery 는 품목을 뺀 나머지 조건(검토 상태, 검색어 등)의 주소 뒷부분이다.
 */
export function ItemPicker({ items, selected, baseQuery }: { items: Item[]; selected: number[]; baseQuery: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<number[]>(selected);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const hrefFor = (ids: number[]) => {
    const query = new URLSearchParams(baseQuery);
    if (ids.length > 0) query.set("item", [...ids].sort((a, b) => a - b).join(","));
    const text = query.toString();
    return text ? `/bid?${text}` : "/bid";
  };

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

  const chosen = items.filter((item) => selected.includes(item.id));
  const label = chosen.length === 0 ? "전체 품목" : chosen.length === 1 ? chosen[0].name : `${chosen[0].name} 외 ${chosen.length - 1}개`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12.5px] font-semibold text-faint">품목</span>
      <div ref={box} className="relative">
        <button
          ref={button}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => {
            setDraft(selected);
            setOpen(!open);
          }}
          className={`flex h-8 min-w-[200px] items-center justify-between gap-3 rounded-md border px-2.5 text-[13px] font-bold ${
            chosen.length > 0 ? "border-brand-navy bg-brand-sky-pale text-brand-navy" : "border-line bg-white text-ink"
          }`}
        >
          {label}
          <span aria-hidden className="text-[10px] text-faint">
            ▼
          </span>
        </button>
        {open && (
          <div className="absolute top-9 left-0 z-20 w-[280px] max-w-[86vw] rounded-lg border border-line bg-white p-2 shadow-lg">
            <div className="flex items-center justify-between px-2 pb-1.5 text-[12.5px] text-muted">
              <span>
                <b className="text-ink">{draft.length}개</b> 고름{draft.length === 0 && " · 고르지 않으면 전체"}
              </span>
              {draft.length > 0 && (
                <button type="button" onClick={() => setDraft([])} className="font-semibold underline">
                  모두 풀기
                </button>
              )}
            </div>
            <ul className="max-h-[250px] overflow-auto">
              {items.map((item) => {
                const checked = draft.includes(item.id);
                return (
                  <li key={item.id}>
                    <label className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] ${checked ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => setDraft(event.target.checked ? [...draft, item.id] : draft.filter((id) => id !== item.id))}
                        className="h-4 w-4 accent-brand-navy"
                      />
                      {item.name}
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line-soft px-1 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="text-[12.5px] font-semibold text-muted underline">
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push(hrefFor(draft));
                }}
                className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover"
              >
                적용{draft.length > 0 ? ` (${draft.length}개)` : " (전체)"}
              </button>
            </div>
          </div>
        )}
      </div>
      {chosen.map((item) => (
        <span key={item.id} className="inline-flex items-center gap-1 rounded-full border border-brand-navy/30 bg-brand-sky-pale py-0.5 pr-1 pl-2.5 text-[12.5px] font-bold text-brand-navy">
          {item.name}
          <Link href={hrefFor(selected.filter((id) => id !== item.id))} aria-label={`${item.name} 빼기`} className="rounded-full px-1.5 leading-none hover:bg-white">
            ×
          </Link>
        </span>
      ))}
      {chosen.length > 0 && (
        <Link href={hrefFor([])} className="text-[12.5px] font-semibold text-muted underline hover:text-brand-navy">
          전체로
        </Link>
      )}
    </div>
  );
}
