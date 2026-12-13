"use client";

// 이력관리 목록의 머리글 필터. 엑셀의 자동 필터처럼 정렬, 직접 입력, 값 체크 목록을 한 창에서 쓴다.

import { buttonClass as sharedButtonClass } from "@/lib/shared/button-style";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BLANK, isColumnActive, type ColumnFilter, type ColumnKey, type Filters } from "../_lib/history";
import { buttonClass } from "./fields";
import { historyHref } from "./history-filters";

const squash = (value: string) => value.toLowerCase().replace(/\s+/g, "");

type Props = {
  column: ColumnKey;
  label: string;
  /** 다른 열의 조건으로 거른 접수에 있는 값 */
  options: string[];
  filters: Filters;
  size: number;
  /** 오른쪽 끝 열은 창을 왼쪽으로 펼친다. */
  align?: "left" | "right" | "center";
  /** header: 표 머리글, chip: 좁은 화면의 카드 목록 위 버튼 */
  variant?: "header" | "chip";
};

export function ColumnFilterButton({ column, label, options, filters, size, align = "left", variant = "header" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const active = isColumnActive(filters.columns[column]);
  const sorted = filters.sort?.key === column ? (filters.sort.desc ? "desc" : "asc") : null;

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  function go(next: Filters) {
    setOpen(false);
    router.replace(historyHref(next, size), { scroll: false });
  }

  const look =
    variant === "header"
      ? `inline-flex max-w-full items-center gap-1 rounded px-1 py-0.5 font-semibold whitespace-nowrap hover:bg-white ${active || sorted ? "text-brand-navy" : "text-muted"}`
      : `${buttonClass} ${active || sorted ? "!border-brand-navy !bg-brand-sky-pale !text-brand-navy" : ""}`;
  const place = align === "right" ? "right-0" : align === "center" ? "left-1/2 -translate-x-1/2" : "left-0";

  return (
    <div ref={box} className={`relative ${variant === "header" ? "w-full" : ""}`}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={`${label} 정렬·필터`}
        className={`${look} cursor-pointer focus-visible:outline-3 focus-visible:outline-brand-sky`}
        onClick={() => setOpen(!open)}
      >
        <span className="truncate">{label}</span>
        {sorted && <span aria-label={sorted === "asc" ? "오름차순" : "내림차순"}>{sorted === "asc" ? "↑" : "↓"}</span>}
        <CaretIcon filled={active} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={`${label} 필터`}
          // 좁은 화면(칩)에서는 버튼 위치와 상관없이 화면 안쪽에 띄워 가로로 넘치지 않게 한다.
          className={`z-30 rounded-lg border border-line bg-white p-3 text-left text-body font-normal text-ink shadow-[0_8px_24px_rgba(20,40,80,0.16)] ${
            variant === "chip" ? "fixed inset-x-4 top-24 mx-auto max-w-[320px]" : `absolute top-full mt-1 w-[260px] ${place}`
          }`}
        >
          <Panel
            label={label}
            options={options}
            current={filters.columns[column]}
            sorted={sorted}
            onSort={(desc) => go({ ...filters, sort: sorted === (desc ? "desc" : "asc") ? undefined : { key: column, desc } })}
            onApply={(filter) => {
              const columns = { ...filters.columns };
              if (filter) columns[column] = filter;
              else delete columns[column];
              go({ ...filters, columns });
            }}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

function Panel({
  label,
  options,
  current,
  sorted,
  onSort,
  onApply,
  onClose,
}: {
  label: string;
  options: string[];
  current: ColumnFilter | undefined;
  sorted: "asc" | "desc" | null;
  onSort: (desc: boolean) => void;
  onApply: (filter: ColumnFilter | undefined) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(current?.text ?? "");
  /** 직접 입력이 없을 때의 체크 */
  const [checked, setChecked] = useState(() => {
    if (current?.only) return new Set(current.only);
    if (current?.except) return new Set(options.filter((v) => !current.except!.includes(v)));
    return new Set(options);
  });
  /** 직접 입력으로 좁힌 목록의 체크. null 이면 보이는 값 모두 */
  const [found, setFound] = useState<Set<string> | null>(null);

  const query = squash(text);
  const visible = query ? options.filter((v) => v !== BLANK && squash(v).includes(query)) : options;
  const isChecked = (v: string) => (query ? (found ? found.has(v) : true) : checked.has(v));
  const allOn = visible.length > 0 && visible.every(isChecked);
  const picked = visible.filter(isChecked);

  function toggle(value: string) {
    const base = new Set(query ? (found ?? visible) : checked);
    if (base.has(value)) base.delete(value);
    else base.add(value);
    if (query) setFound(base);
    else setChecked(base);
  }

  function toggleAll() {
    if (query) setFound(allOn ? new Set() : null);
    else setChecked(allOn ? new Set() : new Set(options));
  }

  function apply() {
    if (picked.length === 0) return;
    if (query) {
      // 입력한 글자가 들어간 값을 모두 두면 '포함' 조건으로 저장해 나중에 생기는 값도 걸린다.
      onApply(picked.length === visible.length ? { text: text.trim() } : { only: picked });
      return;
    }
    if (picked.length === options.length) onApply(undefined);
    else if (picked.length <= options.length - picked.length) onApply({ only: picked });
    else onApply({ except: options.filter((v) => !checked.has(v)) });
  }

  const sortButton = (desc: boolean, name: string) => (
    <button
      type="button"
      aria-pressed={sorted === (desc ? "desc" : "asc")}
      className={`${buttonClass} flex-1 !px-2 ${sorted === (desc ? "desc" : "asc") ? "!border-brand-navy !bg-brand-sky-pale !text-brand-navy" : ""}`}
      onClick={() => onSort(desc)}
    >
      {name}
    </button>
  );

  return (
    <div className="grid gap-2">
      <div className="flex gap-1.5">
        {sortButton(false, "↑ 오름차순")}
        {sortButton(true, "↓ 내림차순")}
      </div>
      <input
        type="search"
        autoFocus
        aria-label={`${label} 직접 입력`}
        placeholder="직접 입력 (들어간 글자로 찾기)"
        className="h-10 w-full rounded-lg border border-line px-2.5 focus-visible:outline-3 focus-visible:outline-brand-sky"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setFound(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            apply();
          }
        }}
      />
      <div className="max-h-[220px] overflow-y-auto rounded-md border border-line-soft py-1">
        <label className="flex cursor-pointer items-center gap-2 border-b border-line-soft px-2 py-1 font-semibold">
          <input type="checkbox" className="size-4 flex-none accent-brand-navy" checked={allOn} onChange={toggleAll} />
          {query ? "찾은 값 모두" : "(모두 선택)"}
        </label>
        {visible.map((value) => (
          <label key={value} className="flex cursor-pointer items-start gap-2 px-2 py-1 hover:bg-[#f6f8fb]">
            <input type="checkbox" className="mt-0.5 size-4 flex-none accent-brand-navy" checked={isChecked(value)} onChange={() => toggle(value)} />
            <span className={`min-w-0 break-words ${value === BLANK ? "text-faint" : ""}`}>{value}</span>
          </label>
        ))}
        {visible.length === 0 && <p className="px-2 py-3 text-center text-faint">맞는 값이 없습니다.</p>}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className={`${sharedButtonClass("md", "secondary")} !px-2.5`} onClick={() => onApply(undefined)}>
          지우기
        </button>
        <button type="button" className={`${sharedButtonClass("md", "secondary")} ml-auto !px-3`} onClick={onClose}>
          취소
        </button>
        <button type="button" disabled={picked.length === 0} className={`${sharedButtonClass("md", "primary")} !px-3`} onClick={apply}>
          확인
        </button>
      </div>
    </div>
  );
}

/** 항목 이름 옆의 작은 역삼각형(▾). 필터를 걸면 남색 점이 함께 보인다. */
function CaretIcon({ filled }: { filled: boolean }) {
  return (
    <span className="inline-flex flex-none items-center gap-0.5">
      {filled && <span aria-label="필터 적용됨" className="size-1.5 rounded-full bg-brand-navy" />}
      <svg viewBox="0 0 10 6" aria-hidden className="h-[5px] w-2 fill-current">
        <path d="M0 0h10L5 6z" />
      </svg>
    </span>
  );
}
