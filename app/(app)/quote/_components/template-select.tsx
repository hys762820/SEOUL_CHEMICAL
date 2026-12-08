"use client";

// 견적서 양식 고르기(2026-12-07 담당자 요청: 양식이 많아져도 목록이 아래로 길게 늘어져 화면을 가리지 않게).
// - 목록 높이를 6줄쯤으로 고정하고 그 안에서 내린다. 양식이 7개 이상이면 맨 위에 '양식 이름 검색' 칸.
// - 아래 공간이 모자라면 위로 펼친다. 방향키 · Enter · Esc 로 고르고, 바깥을 누르면 닫힌다.
// - 맨 위 '기본 양식'에는 '자동 적용' 표시(새 접수에 저절로 쓰는 양식).
// - 자사 견적 · 비교견적(2026-12-08): 양식마다 group 이 있으면 목록 위에 [전체 · 자사 견적 · 비교견적] 으로 거른다.
//   부르는 쪽이 group 을 정해 주면(‘견적서’ 메뉴 위 버튼) 그 묶음만 보이고 목록 위 버튼은 없다.

import { useEffect, useId, useRef, useState } from "react";

export type TemplateGroup = "own" | "compare";
/** tag: 목록에 붙는 작은 표시(비교견적 디자인 이름 등). 같은 tag 끼리 모아 보여 준다 */
export type TemplateOption = { id: string; name: string; group?: TemplateGroup; tag?: string; favorite?: boolean };
export const GROUP_LABEL: Record<TemplateGroup, string> = { own: "자사 견적", compare: "비교견적" };

/** 검색 칸을 보여 주는 양식 수(기본 양식 제외) */
const SEARCH_FROM = 5;
/** 목록 최대 높이(px). 6줄쯤 */
const LIST_MAX = 252;

export function TemplateSelect({
  value,
  options,
  onChange,
  label,
  size = "md",
  className = "",
  group,
  defaultGroup = "own",
  onToggleFavorite,
}: {
  /** 고른 양식 id. ""이면 기본 양식 */
  value: string;
  /** 이름 붙인 양식(기본 양식은 넣지 않는다) */
  options: TemplateOption[];
  onChange: (id: string) => void;
  /** 화면 읽기 프로그램용 이름 */
  label: string;
  size?: "xs" | "sm" | "md";
  className?: string;
  /** 이 묶음만 보여 준다(부르는 쪽이 정함). 없으면 목록 위 버튼으로 고른다 */
  group?: TemplateGroup;
  /** 기본 양식이 어느 묶음인지(기본 양식의 디자인) */
  defaultGroup?: TemplateGroup;
  /** 주면 줄마다 별(즐겨찾기) 단추가 생긴다. 즐겨찾기한 양식은 목록 위쪽에 모인다 */
  onToggleFavorite?: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [upward, setUpward] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const [tab, setTab] = useState<TemplateGroup | "all">("all");
  // 저장 양식이 많아도 찾기 쉽게: 디자인(tag)별로 모으고 그 안에서 이름 순(2026-12-08 담당자 요청)
  const sorted = [...options].sort(
    (a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || (a.tag ?? "").localeCompare(b.tag ?? "", "ko") || a.name.localeCompare(b.name, "ko"),
  );
  const all: TemplateOption[] = [{ id: "", name: "기본 양식", group: defaultGroup }, ...sorted];
  const q = query.trim().toLowerCase();
  const filter = group ?? tab;
  const grouped = filter === "all" ? all : all.filter((o) => (o.group ?? "own") === filter);
  const shown = q ? grouped.filter((o) => `${o.name} ${o.tag ?? ""}`.toLowerCase().includes(q)) : grouped;
  // 묶음 버튼: 부르는 쪽이 묶음을 정하지 않았고, 비교견적 양식이 하나라도 있을 때
  const showTabs = !group && all.some((o) => o.group === "compare");
  const current = all.find((o) => o.id === value) ?? all[0];
  const showSearch = options.length >= SEARCH_FROM;

  // 바깥을 누르면 닫는다
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // 고른 줄이 목록 안에서 보이게 내린다
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function toggle() {
    if (open) return setOpen(false);
    const rect = trigger.current?.getBoundingClientRect();
    const need = LIST_MAX + (showSearch ? 52 : 0) + 16;
    setUpward(Boolean(rect && window.innerHeight - rect.bottom < need && rect.top > need));
    setQuery("");
    setActive(Math.max(0, grouped.findIndex((o) => o.id === value)));
    setOpen(true);
    // 검색 칸이 있으면 바로 입력할 수 있게
    if (showSearch) requestAnimationFrame(() => search.current?.focus());
  }

  function choose(option: TemplateOption | undefined) {
    if (!option) return;
    setOpen(false);
    trigger.current?.focus();
    if (option.id !== value) onChange(option.id);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        toggle();
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (shown.length === 0) return;
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : Math.max(0, shown.length - 1));
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      choose(shown[Math.min(active, shown.length - 1)]);
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      setOpen(false);
      if (e.key === "Escape") trigger.current?.focus();
    }
  }

  const height = size === "xs" ? "h-8 rounded-md text-[12.5px]" : size === "sm" ? "h-[35px] rounded-[9px] text-[13px]" : "h-10 rounded-lg text-[13.5px]";

  return (
    <div ref={box} className={`relative min-w-0 ${className}`} onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        aria-label={`${label}: ${current.name}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        className={`flex w-full min-w-0 cursor-pointer items-center gap-2 border bg-white px-2.5 font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand-sky ${height} ${open ? "border-brand-sky" : "border-line hover:border-[#b8c4d6]"}`}
        onClick={toggle}
      >
        <span className="min-w-0 flex-1 truncate text-left">{current.name}</span>
        {current.id === "" && <AutoBadge />}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className={`absolute inset-x-0 z-30 min-w-[220px] overflow-hidden rounded-lg border border-line bg-white shadow-lg ${upward ? "bottom-full mb-1" : "top-full mt-1"}`}>
          {showTabs && (
            <div className="flex gap-1 border-b border-line-soft p-1.5" role="group" aria-label="양식 묶음">
              {(["all", "own", "compare"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  className={`h-7 flex-1 cursor-pointer rounded-md text-[12px] font-bold ${tab === key ? "bg-brand-navy text-white" : "text-muted hover:bg-brand-sky-pale hover:text-brand-navy"}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setTab(key);
                    setActive(0);
                  }}
                >
                  {key === "all" ? "전체" : GROUP_LABEL[key]}
                </button>
              ))}
            </div>
          )}
          {showSearch && (
            <div className="relative border-b border-line-soft p-2">
              {/* 검색 칸: 안내 글 대신 이력관리 검색 칸과 같은 돋보기 그림(2026-12-08 담당자 요청) */}
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-faint"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={search}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                aria-label="양식 검색(이름 · 디자인)"
                aria-controls={`${id}-list`}
                className="h-8 w-full rounded-md border border-line bg-[#f6f8fb] pr-2.5 pl-8 text-[13px] outline-none focus:border-brand-sky focus:bg-white"
              />
            </div>
          )}
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="overflow-y-auto py-1" style={{ maxHeight: LIST_MAX }}>
            {shown.length === 0 && <li className="px-3 py-2 text-[12.5px] text-faint">{q ? "맞는 양식이 없습니다" : "이 묶음에 저장한 양식이 없습니다"}</li>}
            {shown.map((option, index) => {
              const selected = option.id === value;
              return (
                <li
                  key={option.id || "default"}
                  role="option"
                  aria-selected={selected}
                  data-index={index}
                  className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-[13px] ${index === active ? "bg-brand-sky-pale" : ""} ${selected ? "font-bold text-brand-navy" : "text-ink"}`}
                  onMouseEnter={() => setActive(index)}
                  // 누르는 순간 버튼에서 포커스가 빠져 닫히지 않게 mousedown 을 막는다
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(option)}
                >
                  <span className="w-3.5 shrink-0 text-brand-navy" aria-hidden>
                    {selected ? "✓" : ""}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option.name}</span>
                  {/* 디자인 이름 표시는 뺐다(2026-12-08 담당자 요청). 정렬 · 검색에는 그대로 쓴다 */}
                  {onToggleFavorite && option.id && (
                    <button
                      type="button"
                      aria-label={option.favorite ? `${option.name} 즐겨찾기 빼기` : `${option.name} 즐겨찾기`}
                      aria-pressed={Boolean(option.favorite)}
                      title={option.favorite ? "즐겨찾기 빼기" : "즐겨찾기(자주 쓰는 양식)"}
                      className={`flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-[15px] leading-none ${option.favorite ? "text-[#e0a100]" : "text-[#c5cbd6] hover:text-[#e0a100]"}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(option.id);
                      }}
                    >
                      {option.favorite ? "★" : "☆"}
                    </button>
                  )}
                  {option.id === "" && <AutoBadge />}
                </li>
              );
            })}
          </ul>
          {options.length > 0 && (
            <p className="border-t border-line-soft px-3 py-1.5 text-[11px] text-faint">저장 양식 {options.length}개{q ? ` · 검색 결과 ${shown.filter((o) => o.id).length}개` : ""}</p>
          )}
        </div>
      )}
    </div>
  );
}

function AutoBadge() {
  return (
    <span className="shrink-0 rounded border border-[#bfe0f0] bg-[#eef8fd] px-1.5 py-px text-[10.5px] font-bold text-[#17739c]" title="새 접수의 견적서에 자동으로 적용되는 양식">
      자동 적용
    </span>
  );
}
