"use client";

// 뉴스 기간 고르기 (2026-12-12 UI 세부 뉴스 6): 붙은 버튼 묶음 [최근 3일][최근 7일][최근 30일][기간 설정].
// 모양·동작은 규제 탭(regulation/_components/list-toolbar.tsx 의 PeriodButtons, period-range.tsx)과 같게 하되, 다른 메뉴 폴더 파일은 불러 쓰지 않고 여기에 따로 둔다.
//   - [기간 설정]을 누르면 그 자리에서 상자: 시작일·종료일 + [적용]. Esc 또는 바깥을 누르면 닫힌다.
//   - 직접 고른 기간이면 버튼이 남색이고 "12.01~12.10"처럼 보인다. 옆 ✕ 는 최근 30일로 되돌린다.
//   - 고를 수 있는 날은 min ~ max(오늘 기준 30일 전 ~ 오늘). 손으로 친 날이 범위 밖이면 [적용]을 막고 한 줄 안내(남색 글씨).
//   - 규제와 달리 주소를 바꾸지 않고 화면 상태만 바꾼다(onPreset·onRange). 새 패키지 없음.

import { useEffect, useId, useRef, useState } from "react";

const BTN = "cursor-pointer px-3 py-1 text-body font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-sky";
const on = (active: boolean) => (active ? "bg-brand-navy text-white" : "bg-white text-ink hover:bg-canvas");
/** 버튼에 보이는 짧은 날짜 "2026-12-01" → "12.01" (전체 날짜는 마우스를 올리면) */
const short = (ymd: string) => ymd.slice(5).replace("-", ".");

export function PeriodPicker<K extends string>({
  presets,
  value,
  range,
  min,
  max,
  onPreset,
  onRange,
  onReset,
}: {
  presets: readonly { key: K; label: string }[];
  /** 고른 버튼. 직접 고른 기간이면 null */
  value: K | null;
  /** 직접 고른 기간 (없으면 null) */
  range: { from: string; to: string } | null;
  min: string;
  max: string;
  onPreset: (key: K) => void;
  onRange: (from: string, to: string) => void;
  /** ✕: 기본 기간(최근 30일)으로 */
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div role="group" aria-label="기간" className="inline-flex shrink-0 rounded-md border border-line text-body">
      {presets.map((p, i) => (
        <button
          key={p.key}
          type="button"
          aria-pressed={value === p.key}
          onClick={() => onPreset(p.key)}
          className={`${BTN} ${i === 0 ? "rounded-l-md" : "border-l border-line"} ${on(value === p.key)}`}
        >
          {p.label}
        </button>
      ))}
      <div ref={box} className="relative flex">
        <button
          ref={button}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={id}
          aria-pressed={range !== null}
          title={range ? `기간 ${range.from} ~ ${range.to} (누르면 고치기)` : undefined}
          onClick={() => setOpen((v) => !v)}
          className={`${BTN} border-l border-line tabular-nums ${range ? "" : "rounded-r-md"} ${on(range !== null)}`}
        >
          {range ? `${short(range.from)}~${short(range.to)}` : "기간 설정"}
        </button>
        {range && (
          <button
            type="button"
            aria-label="기간 풀기(최근 30일)"
            title="기간 풀기(최근 30일)"
            onClick={() => {
              setOpen(false);
              onReset();
            }}
            className="cursor-pointer rounded-r-md border-l border-white/30 bg-brand-navy px-1.5 py-1 text-tag text-white hover:bg-brand-navy-hover focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            ✕
          </button>
        )}
        {open && (
          <div id={id} role="dialog" aria-label="기간 설정" className="absolute top-9 right-0 z-30 w-[260px] rounded-lg border border-line bg-white p-3 shadow-md">
            <RangeForm
              range={range}
              min={min}
              max={max}
              onApply={(from, to) => {
                setOpen(false);
                onRange(from, to);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/** 시작일·종료일 + [적용]. 시작일을 비우면 30일 전부터, 종료일을 비우면 오늘까지 */
function RangeForm({ range, min, max, onApply }: { range: { from: string; to: string } | null; min: string; max: string; onApply: (from: string, to: string) => void }) {
  const [from, setFrom] = useState(range?.from ?? "");
  const [to, setTo] = useState(range?.to ?? "");
  const out = (d: string) => d !== "" && (d < min || d > max);
  const badRange = out(from) || out(to);
  const reversed = !badRange && from !== "" && to !== "" && from > to;
  const field = "w-[150px] rounded-md border border-line px-2 py-1";

  return (
    <form
      noValidate // 브라우저 기본 말풍선 대신 아래 한 줄 안내를 쓴다
      onSubmit={(e) => {
        e.preventDefault();
        if (!badRange && !reversed) onApply(from || min, to || max);
      }}
      className="text-body font-normal text-ink"
    >
      <label className="mb-2 flex items-center justify-between gap-2">
        <span>시작일</span>
        <input type="date" value={from} min={min} max={max} aria-invalid={out(from) || undefined} onChange={(e) => setFrom(e.target.value)} className={field} />
      </label>
      <label className="mb-2 flex items-center justify-between gap-2">
        <span>종료일</span>
        <input type="date" value={to} min={min} max={max} aria-invalid={out(to) || undefined} onChange={(e) => setTo(e.target.value)} className={field} />
      </label>
      <p className="mb-2 text-sub break-keep">시작일을 비우면 30일 전부터, 종료일을 비우면 오늘까지</p>
      {badRange && (
        <p role="alert" className="mb-2 text-sub font-semibold text-brand-navy">
          최근 30일 안에서 골라 주세요.
        </p>
      )}
      {reversed && (
        <p role="alert" className="mb-2 text-sub font-semibold text-brand-navy">
          시작일이 종료일보다 늦습니다. 날짜를 고쳐 주세요.
        </p>
      )}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={badRange || reversed}
          className="cursor-pointer rounded-md bg-brand-navy px-3 py-1 font-semibold text-white hover:bg-brand-navy-hover disabled:cursor-not-allowed disabled:opacity-40"
        >
          적용
        </button>
      </div>
    </form>
  );
}
