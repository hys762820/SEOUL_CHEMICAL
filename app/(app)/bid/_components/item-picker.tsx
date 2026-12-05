"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { id: number; name: string };

type Props = {
  items: Item[];
  selected: number[];
  /** 품목과 마감 포함 여부를 뺀 나머지 조건(검토 상태, 검색어 등)의 주소 뒷부분 */
  baseQuery: string;
  /** 이 고르기가 있는 화면의 주소. 기본은 입찰 공고(/bid) */
  path?: string;
  /** 값을 주면 목록 아래에 '마감·취소된 공고 포함' 체크 상자가 생긴다(입찰 공고 화면만 쓴다). */
  includeClosed?: boolean;
  /** 품목별 건수. 주면 목록의 품목 이름 옆에 보여 준다. */
  counts?: Record<number, number>;
  /** '전체 품목'이 없는 화면(단가 추세). 하나도 고르지 않으면 화면이 첫 품목을 고른다. */
  required?: boolean;
};

/**
 * 품목 여러 개 고르기. 단추를 누르면 체크 상자 목록이 열리고, '적용'을 눌러야 화면이 바뀐다.
 * 고른 품목은 단추 글자("염화칼슘 외 1개")로만 보여 주고, 빼려면 목록에서 체크를 푼다.
 * 입찰의 네 화면(입찰 공고, 개찰 결과, 단가 추세, 업체 분석)이 같이 쓴다. 주소는 ?item=1,3 꼴이다.
 */
export function ItemPicker({ items, selected, baseQuery, path = "/bid", includeClosed, counts, required = false }: Props) {
  const router = useRouter();
  const withClosed = includeClosed !== undefined;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<number[]>(selected);
  const [draftClosed, setDraftClosed] = useState(includeClosed ?? false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const hrefFor = (ids: number[], closed: boolean) => {
    const query = new URLSearchParams(baseQuery);
    if (closed) query.set("closed", "1");
    if (ids.length > 0) query.set("item", [...ids].sort((a, b) => a - b).join(","));
    const text = query.toString();
    return text ? `${path}?${text}` : path;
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
  const itemLabel = chosen.length === 0 ? "전체 품목" : chosen.length === 1 ? chosen[0].name : `${chosen[0].name} 외 ${chosen.length - 1}개`;
  // 마감·취소된 공고까지 보는 중이면 단추 글자에 적어, 창을 열지 않아도 알 수 있게 한다.
  const label = includeClosed ? `${itemLabel} · 마감 포함` : itemLabel;
  // 품목을 꼭 하나는 골라야 하는 화면에서는 하나만 고른 것이 기본이라 강조하지 않는다.
  const active = (required ? chosen.length > 1 : chosen.length > 0) || includeClosed === true;
  const emptyNote = required ? "고르지 않으면 첫 품목" : "고르지 않으면 전체";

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
            setDraftClosed(includeClosed ?? false);
            setOpen(!open);
          }}
          className={`flex h-8 min-w-[170px] items-center justify-between gap-3 rounded-md border px-2.5 text-[13px] font-bold ${
            active ? "border-brand-navy bg-brand-sky-pale text-brand-navy" : "border-line bg-white text-ink"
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
                <b className="text-ink">{draft.length}개</b> 고름{draft.length === 0 && ` · ${emptyNote}`}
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
                const count = counts?.[item.id];
                return (
                  <li key={item.id}>
                    <label className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] ${checked ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => setDraft(event.target.checked ? [...draft, item.id] : draft.filter((id) => id !== item.id))}
                        className="h-4 w-4 accent-brand-navy"
                      />
                      <span className="flex-1">{item.name}</span>
                      {count !== undefined && <span className={`text-[12.5px] font-semibold ${checked ? "text-brand-navy" : "text-faint"}`}>{count.toLocaleString("ko-KR")}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
            {withClosed && (
              <label className={`mt-1.5 flex cursor-pointer items-center gap-2 border-t border-line-soft px-2 pt-2 pb-0.5 text-[13.5px] ${draftClosed ? "font-bold text-brand-navy" : "text-ink"}`}>
                <input type="checkbox" checked={draftClosed} onChange={(event) => setDraftClosed(event.target.checked)} className="h-4 w-4 accent-brand-navy" />
                마감·취소된 공고 포함
              </label>
            )}
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line-soft px-1 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="text-[12.5px] font-semibold text-muted underline">
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push(hrefFor(draft, withClosed && draftClosed));
                }}
                className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover"
              >
                적용{draft.length > 0 ? ` (${draft.length}개)` : required ? " (첫 품목)" : " (전체)"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
