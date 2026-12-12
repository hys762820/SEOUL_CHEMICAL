"use client";

// 뉴스 검색 줄의 품목 고르기 (2026-12-12 뉴스 10). 모양과 고르는 방식은 견적 이력관리 표 머리글 필터(quote/_components/column-filter.tsx)를 따르되,
// 다른 메뉴 폴더 파일은 불러 쓰지 않고 여기에 따로 둔다. 정렬 단추는 없다.
//   - 위에서부터: 찾기 칸 → (모두 선택)·품목 체크 목록 → 화학 관련만(chemical 을 줄 때만: 나라별 소식(KOTRA) 탭) → 지우기 / 취소·확인
//   - 고르는 동안은 화면이 바뀌지 않고 [확인]을 눌러야 반영한다. 취소·Esc·바깥 누르기는 바꾼 것을 버린다.
//   - 찾기 칸에 적으면 찾은 품목이 모두 체크된 채 나오고, [확인]하면 그 안에서 체크한 것만 고른다(견적과 같게).

import { useEffect, useRef, useState } from "react";
import { findProducts, productsLabel, toSelection, type ProductFilter } from "../_lib/product-filter";

const BUTTON =
  "inline-flex h-10 cursor-pointer items-center justify-center rounded-lg border px-3 text-body font-bold whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";
const PLAIN = `${BUTTON} border-line bg-white text-ink hover:bg-brand-sky-pale hover:text-brand-navy`;
const PRIMARY = `${BUTTON} border-brand-navy bg-brand-navy text-white hover:bg-brand-navy-hover`;

type Chemical = { checked: boolean; onChange: (checked: boolean) => void };

export function ProductPicker({
  filters,
  value,
  onChange,
  chemical,
}: {
  filters: ProductFilter[];
  /** 고른 품목 이름들. 빈 목록 = 전체 품목(거르지 않음) */
  value: string[];
  onChange: (value: string[]) => void;
  chemical?: Chemical;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const label = productsLabel(value);
  // "화학 관련만"은 켜진 것이 기본이라, 풀었을 때만(기본이 아닐 때만) 단추 테두리까지 하늘색으로 알린다
  const showingAll = chemical ? !chemical.checked : false;
  const state = [value.length ? value.join(", ") : "전체 품목", showingAll ? "화학 관련이 아닌 기사도 보는 중" : ""].filter(Boolean).join(" · ");

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`품목: ${state}`}
        title={value.length || showingAll ? state : undefined}
        onClick={() => setOpen((v) => !v)}
        // 폭을 고정한다: 글자에 맞춰 넓어지면 탭 줄에 안 들어가 검색 묶음이 아래로 내려간다 (2026-12-12 뉴스 6)
        className={`flex w-[116px] cursor-pointer items-center gap-1 rounded-md border bg-white px-2 py-1 text-body font-semibold outline-none focus-visible:border-brand-sky ${
          showingAll ? "border-[#1c6f99]" : "border-line"
        } ${value.length || showingAll ? "text-[#1c6f99]" : "text-ink"}`}
      >
        <span className="truncate">{label.name}</span>
        {label.more && <span className="shrink-0">{label.more}</span>}
        <span aria-hidden className="ml-auto shrink-0 text-tag">
          ▾
        </span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="품목 고르기"
          className="absolute top-full left-0 z-30 mt-1 w-[280px] max-w-[86vw] rounded-lg border border-line bg-white p-3 text-left text-body font-normal text-ink shadow-[0_8px_24px_rgba(20,40,80,0.16)]"
        >
          <Panel
            filters={filters}
            value={value}
            chemical={chemical?.checked}
            onCancel={close}
            onApply={(names, chemicalOnly) => {
              onChange(names);
              if (chemicalOnly !== undefined) chemical?.onChange(chemicalOnly);
              close();
            }}
          />
        </div>
      )}
    </div>
  );
}

/** 펼친 창. 열 때마다 새로 그려져 지금 고른 값에서 시작한다 */
function Panel({
  filters,
  value,
  chemical,
  onCancel,
  onApply,
}: {
  filters: ProductFilter[];
  value: string[];
  /** 화학 관련만(체크칸을 보일 때만) */
  chemical: boolean | undefined;
  onCancel: () => void;
  onApply: (names: string[], chemical: boolean | undefined) => void;
}) {
  const everything = filters.map((p) => p.name);
  const [text, setText] = useState("");
  /** 찾기 칸이 비었을 때의 체크 */
  const [checked, setChecked] = useState(() => new Set(value.length ? value : everything));
  /** 찾기 칸으로 줄인 목록의 체크. null 이면 보이는 품목 모두 */
  const [found, setFound] = useState<Set<string> | null>(null);
  const [chemicalOnly, setChemicalOnly] = useState(chemical);
  const [warn, setWarn] = useState(false);

  const searching = text.trim() !== "";
  const visible = findProducts(text, filters);
  const isChecked = (name: string) => (searching ? (found ? found.has(name) : true) : checked.has(name));
  const picked = visible.filter((p) => isChecked(p.name)).map((p) => p.name);
  const allOn = visible.length > 0 && picked.length === visible.length;

  function keep(next: Set<string>) {
    setWarn(false);
    if (searching) setFound(next);
    else setChecked(next);
  }
  function toggle(name: string) {
    const next = new Set(picked);
    if (!next.delete(name)) next.add(name);
    keep(next);
  }
  function apply() {
    if (picked.length === 0) setWarn(true);
    else onApply(toSelection(picked, filters), chemicalOnly);
  }

  return (
    <div className="grid gap-2">
      <input
        type="search"
        autoFocus
        aria-label="품목 이름·HS 찾기"
        placeholder="품목 이름·HS 찾기"
        className="h-10 w-full rounded-lg border border-line px-2.5 outline-none placeholder:text-faint focus:border-brand-sky"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setFound(null);
          setWarn(false);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          apply();
        }}
      />
      <div role="group" aria-label="품목" className="max-h-[280px] overflow-y-auto rounded-md border border-line-soft py-1">
        <label className="flex cursor-pointer items-center gap-2 border-b border-line-soft px-2 py-1 font-semibold">
          <input
            type="checkbox"
            className="size-4 flex-none accent-brand-navy"
            checked={allOn}
            ref={(el) => {
              if (el) el.indeterminate = picked.length > 0 && !allOn;
            }}
            onChange={() => keep(new Set(allOn ? [] : visible.map((p) => p.name)))}
          />
          (모두 선택)
        </label>
        {visible.map((p) => (
          <label key={p.name} className="flex cursor-pointer items-start gap-2 px-2 py-1 hover:bg-[#f6f8fb]">
            <input type="checkbox" className="mt-0.5 size-4 flex-none accent-brand-navy" checked={isChecked(p.name)} onChange={() => toggle(p.name)} />
            <span className="min-w-0 break-words">
              {p.name}
              {p.hs.length ? ` (HS ${p.hs.join("·")})` : ""}
            </span>
          </label>
        ))}
        {visible.length === 0 && <p className="px-2 py-3 text-center text-faint">맞는 품목이 없습니다.</p>}
      </div>
      {chemicalOnly !== undefined && (
        <label className="flex cursor-pointer items-center gap-2 border-t border-line-soft px-2 pt-2">
          <input type="checkbox" className="size-4 flex-none accent-brand-navy" checked={chemicalOnly} onChange={(e) => setChemicalOnly(e.target.checked)} />
          화학 관련만
        </label>
      )}
      {warn && (
        <p role="alert" className="px-2 font-semibold text-brand-navy">
          품목을 하나 이상 골라 주세요.
        </p>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={PLAIN}
          onClick={() => {
            // 처음 상태(전체 품목, 화학 관련만 켜짐)로 체크만 되돌린다. 화면에는 [확인]을 눌러야 반영
            setText("");
            setFound(null);
            setChecked(new Set(everything));
            setChemicalOnly((v) => (v === undefined ? v : true));
            setWarn(false);
          }}
        >
          지우기
        </button>
        <button type="button" className={`${PLAIN} ml-auto`} onClick={onCancel}>
          취소
        </button>
        <button type="button" className={PRIMARY} onClick={apply}>
          확인
        </button>
      </div>
    </div>
  );
}
