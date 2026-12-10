"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** count 를 주면 목록에서 이름 오른쪽에 건수를 보여 준다(단추 글자에는 넣지 않는다). */
type Option = { value: string; label: string; count?: number };
type Group = {
  /** 주소에 쓰는 이름(예: item, method) */
  key: string;
  title: string;
  options: Option[];
  selected: string;
  /** 이 값을 고르면 주소에 넣지 않는다(예: 하한율 '전체'). 단추 글자에도 적지 않는다. */
  omitValue?: string;
  /** 이 값을 고르면 주소에는 넣되 단추 글자에는 적지 않는다(예: 계약방법 '전체'). */
  hideInLabel?: string;
};

type Props = {
  /** 왼쪽부터 한 칸씩 나란히 두는 묶음. 묶음마다 하나만 고른다. */
  groups: Group[];
  path: string;
  /** 이 드롭다운이 다루지 않는 조건(기간 등)의 주소 뒷부분. 그대로 이어 붙인다. */
  baseQuery: string;
  /** 첫 묶음(품목)에 딸린 조건(농도 등)의 주소 뒷부분. 첫 묶음을 바꾸지 않았을 때만 이어 붙인다. */
  firstBoundQuery?: string;
};

/**
 * 여러 묶음에서 하나씩 고르는 드롭다운(단가 추세의 품목·계약방법·하한율).
 * 단추를 누르면 묶음들이 옆으로 나란히 열리고, '적용'을 눌러야 화면이 바뀐다.
 * 고른 값은 단추 글자("염화칼슘 · 경쟁입찰")로 보여 준다.
 */
export function ChoicePicker({ groups, path, baseQuery, firstBoundQuery }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const now = () => Object.fromEntries(groups.map((group) => [group.key, group.selected]));
  const [draft, setDraft] = useState<Record<string, string>>(now);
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

  const apply = () => {
    const query = new URLSearchParams(baseQuery);
    for (const group of groups) {
      const value = draft[group.key];
      if (value && value !== group.omitValue) query.set(group.key, value);
    }
    if (firstBoundQuery && groups[0] && draft[groups[0].key] === groups[0].selected) {
      for (const [key, value] of new URLSearchParams(firstBoundQuery)) query.set(key, value);
    }
    setOpen(false);
    const text = query.toString();
    router.push(text ? `${path}?${text}` : path);
  };

  const label = groups
    .map((group) => (group.selected === (group.hideInLabel ?? group.omitValue) ? null : group.options.find((option) => option.value === group.selected)?.label))
    .filter(Boolean)
    .join(" · ");
  const heading = "px-2 pt-1 pb-1 text-[12px] font-bold text-faint";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* 단추 글자가 곧 지금 조건이라 이름표를 붙이지 않는다. */}
      <div ref={box} className="relative">
        <button
          ref={button}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          aria-label={`필터: ${label || "전체"}`}
          onClick={() => {
            setDraft(now());
            setOpen(!open);
          }}
          className="flex h-8 min-w-[170px] items-center justify-between gap-3 rounded-md border border-line bg-white px-2.5 text-[13px] font-bold text-ink"
        >
          {label || "전체"}
          <span aria-hidden className="text-[10px] text-faint">
            ▼
          </span>
        </button>
        {open && (
          <div className="absolute top-9 left-0 z-20 w-max max-w-[92vw] rounded-lg border border-line bg-white p-2 shadow-lg">
            <div className="flex gap-2">
              {groups.map((group, index) => (
                <div key={group.key} className={`min-w-[140px] ${index > 0 ? "border-l border-line-soft pl-2" : ""}`}>
                  <div className={heading}>{group.title}</div>
                  <ul role="radiogroup" aria-label={group.title} className="max-h-[250px] overflow-auto">
                    {group.options.map((option) => {
                      const checked = draft[group.key] === option.value;
                      return (
                        <li key={option.value}>
                          <label
                            className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] whitespace-nowrap ${checked ? "bg-brand-sky-pale font-bold text-brand-navy" : "text-ink hover:bg-canvas"}`}
                          >
                            <input
                              type="radio"
                              name={`choice-${group.key}`}
                              checked={checked}
                              onChange={() => setDraft({ ...draft, [group.key]: option.value })}
                              className="h-4 w-4 accent-brand-navy"
                            />
                            <span className="flex-1">{option.label}</span>
                            {option.count !== undefined && (
                              <span className={`ml-3 text-[12.5px] font-semibold ${checked ? "text-brand-navy" : "text-faint"}`}>{option.count.toLocaleString("ko-KR")}</span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-line-soft px-1 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="text-[12.5px] font-semibold text-muted underline">
                취소
              </button>
              <button type="button" onClick={apply} className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover">
                적용
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
