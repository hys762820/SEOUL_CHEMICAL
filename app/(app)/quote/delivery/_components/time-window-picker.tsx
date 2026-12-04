"use client";

import { useEffect, useRef, useState } from "react";
import { clock12, exactAt, exactWindow, isFree, koClock, parseDigitsClock, windowText, type Half, WINDOW_SOURCE_LABEL, windowLabel, type TimeWindow, type WindowSource } from "../_lib/time-window";
import { badge } from "./ui";

/** 시간표 칸: 오전 6:00~11:30, 오후 12:00~8:00 (30분 단위) */
const AM = Array.from({ length: 12 }, (_, i) => 6 * 60 + i * 30);
const PM = Array.from({ length: 17 }, (_, i) => 12 * 60 + i * 30);

/**
 * 배송지 약속 시간대. 엑셀·메모에 있으면 그 값을 보여 주고, 없거나 전화로 바뀌면 여기서 정한다.
 * 시간표에서 두 번 누른다: 처음 = 부터, 다음 = 까지. 시간표에 없는 시각(9시 25분 등)은 [직접 적기].
 * onChange(null) 은 직접 정한 값을 지우고 엑셀·메모 값으로 돌아간다.
 */
export function TimeWindowPicker({
  name,
  value,
  source,
  sheetValue,
  onChange,
  freeLabel = "배송 희망 시간",
  lateMin = 0,
  boxClass,
}: {
  name: string;
  value: TimeWindow | null;
  source: WindowSource | null;
  /** 엑셀·메모에서 읽은 값 (되돌리기용) */
  sheetValue: TimeWindow | null;
  onChange: (w: TimeWindow | null) => void;
  /** 약속 시간이 없을 때 버튼 글자 */
  freeLabel?: string;
  /** 약속에 늦는 분 (배차 결과). 0보다 크면 빨갛게 */
  lateMin?: number;
  /** 버튼 크기를 옆 입력 칸과 맞출 때 (예: 납품 일정 줄) */
  boxClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const free = isFree(value);

  // 날짜 칸처럼 버튼 바로 아래에 떠서 열린다 (옆 칸을 밀지 않음). 바깥을 누르면 닫힌다.
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span ref={box} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${name} 약속 시간: ${windowLabel(value)}`}
        className={`inline-flex cursor-pointer items-center gap-1 border font-semibold whitespace-nowrap tabular-nums ${boxClass ?? "rounded px-1.5 py-0.5 text-[11.5px]"} ${
          free
            ? `${boxClass ? "border-line bg-white" : "border-dashed border-line"} text-faint hover:border-brand-sky hover:text-brand-navy`
            : lateMin > 0
              ? "border-[#f3b4b4] bg-[#fde8e8] text-[#b42318]"
              : "border-brand-sky bg-brand-sky-pale text-brand-navy"
        }`}
        title={source ? `배송 희망 시간 (${WINDOW_SOURCE_LABEL[source]})` : "배송 희망 시간 정하기"}
      >
        {free ? freeLabel : `희망 ${windowText(value).replace(/ ~ /, "~").replace(/ \(±\d+분\)$/, "")}`}
        {!free && lateMin > 0 && <span>· {lateMin}분 늦음</span>}
      </button>
      {open && (
        <TimeGrid
          name={name}
          value={value}
          source={source}
          sheetValue={sheetValue}
          onChange={onChange}
          onDone={() => setOpen(false)}
        />
      )}
    </span>
  );
}

function TimeGrid({
  name,
  value,
  source,
  sheetValue,
  onChange,
  onDone,
}: {
  name: string;
  value: TimeWindow | null;
  source: WindowSource | null;
  sheetValue: TimeWindow | null;
  onChange: (w: TimeWindow | null) => void;
  onDone: () => void;
}) {
  // 누르는 중인 값: 부터를 누르면 까지를 기다린다
  // '딱 그 시간'이면 그 시각 한 칸만 칠한다
  const at0 = exactAt(value);
  const [from, setFrom] = useState<number | null>(at0 ?? value?.from ?? null);
  const [to, setTo] = useState<number | null>(at0 ?? value?.to ?? null);
  const [step, setStep] = useState<"from" | "to">("from");
  const [hover, setHover] = useState<number | null>(null);
  const [bad, setBad] = useState(false);
  // 직접 적기: 숫자만 적으면 00:00 모양으로 채워진다. 1~5시는 오후로 본다 (02:00 → 오후 2시)
  const [typedFrom, setTypedFrom] = useState("");
  const [typedTo, setTypedTo] = useState("");
  const [halfFrom, setHalfFrom] = useState<Half>("am");
  const [halfTo, setHalfTo] = useState<Half | null>(null);
  const toHalf: Half = halfTo ?? halfFrom;
  const applyTyped = () => {
    const f = parseDigitsClock(typedFrom, halfFrom);
    const t = parseDigitsClock(typedTo, toHalf);
    if (f === undefined || t === undefined || (f == null && t == null) || (f != null && t != null && t < f)) return setBad(true);
    setBad(false);
    onChange(f != null && f === t ? exactWindow(f) : { from: f, to: t });
    onDone();
  };
  // [딱 이 시간]: 부터 칸에 적은 시각 하나로
  const applyExact = () => {
    const f = parseDigitsClock(typedFrom, halfFrom);
    if (f == null) return setBad(true);
    setBad(false);
    onChange(exactWindow(f));
    onDone();
  };

  const press = (t: number) => {
    // 같은 칸을 한 번 더 누르면 '딱 그 시간' (앞뒤 30분 여유)
    if (step === "to" && t === from) {
      setTo(t);
      onChange(exactWindow(t));
      onDone();
      return;
    }
    if (step === "from" || (from != null && t < from)) {
      setFrom(t);
      setTo(null);
      setStep("to");
      onChange({ from: t, to: null });
      return;
    }
    setTo(t);
    onChange({ from, to: t });
    onDone();
  };
  const onlyUntil = () => {
    setFrom(null);
    setTo(null);
    setStep("to");
  };

  // 칠할 범위 (까지를 고르는 중이면 마우스 위치까지 미리 보여 줌)
  const end = step === "to" && hover != null && (from == null || hover > from) ? hover : to;
  const inRange = (t: number) => (from == null ? end != null && t < end : end != null ? t > from && t < end : false);
  const isEdge = (t: number) => t === from || t === end;

  const hint =
    step === "from"
      ? "시작 시간을 누르세요"
      : from == null
        ? "끝 시간을 누르세요 (처음부터 ~ 끝)"
        : `끝 시간을 누르세요 · 같은 칸 한 번 더 = 딱 ${koClock(from)}`;

  const cell = (t: number) => (
    <button
      key={t}
      type="button"
      onClick={() => press(t)}
      onMouseEnter={() => setHover(t)}
      onMouseLeave={() => setHover(null)}
      aria-label={`${name} ${koClock(t)}`}
      aria-pressed={isEdge(t)}
      className={`h-8 cursor-pointer rounded-md text-[12.5px] tabular-nums transition-colors ${
        isEdge(t)
          ? "bg-brand-navy font-bold text-white"
          : inRange(t)
            ? "bg-brand-sky-pale font-semibold text-brand-navy"
            : "text-ink hover:bg-canvas"
      }`}
    >
      {clock12(t)}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-label={`${name} 약속 시간`}
      className="absolute top-full left-0 z-30 mt-1 w-[372px] rounded-xl border border-line bg-white p-3 text-[12.5px] shadow-[0_8px_24px_rgba(16,24,40,0.14)]"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-semibold text-brand-navy">{hint}</span>
        <button type="button" className="cursor-pointer text-[12px] font-semibold text-muted hover:text-brand-navy" onClick={onlyUntil}>
          ~까지만
        </button>
      </div>

      {(
        [
          ["오전", AM],
          ["오후", PM],
        ] as const
      ).map(([label, list]) => (
        <div key={label} className="flex gap-2 border-t border-line-soft py-1.5 first-of-type:border-t-0">
          <span className="w-7 shrink-0 pt-2 text-[11.5px] font-bold text-faint">{label}</span>
          <div className="grid flex-1 grid-cols-6 gap-1">{list.map(cell)}</div>
        </div>
      ))}

      <div className="mt-2 flex items-center gap-1.5 border-t border-line-soft pt-2.5">
        <span className="text-[11.5px] font-bold text-faint">직접</span>
        <ClockBox half={halfFrom} onHalf={setHalfFrom} value={typedFrom} onChange={setTypedFrom} label={`${name} 직접 부터`} placeholder="부터" onEnter={applyTyped} />
        <span className="text-muted">~</span>
        <ClockBox half={toHalf} onHalf={setHalfTo} value={typedTo} onChange={setTypedTo} label={`${name} 직접 까지`} placeholder="까지" onEnter={applyTyped} />
      </div>
      {bad && <p className="mt-1 text-[11.5px] text-[#b42318]">시간을 다시 확인하세요 (예: 오전 930 ~ 오후 230)</p>}
      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          disabled={!typedFrom}
          title="부터 칸에 적은 시각 하나로 (앞뒤 30분 여유)"
          className="h-8 cursor-pointer rounded-md border border-line px-2.5 text-[12px] font-semibold text-brand-navy hover:bg-brand-sky-pale disabled:cursor-default disabled:opacity-40"
          onClick={applyExact}
        >
          딱 이 시간
        </button>
        <button
          type="button"
          className="h-8 cursor-pointer rounded-md px-2.5 text-[12px] font-semibold text-muted hover:bg-canvas hover:text-brand-navy"
          onClick={() => {
            onChange({ from: null, to: null });
            onDone();
          }}
        >
          무관
        </button>
        <button
          type="button"
          disabled={source !== "manual"}
          title={sheetValue ? `직접 정한 값을 지우고 엑셀·메모 값(${windowText(sheetValue)})으로` : "직접 정한 값을 지우기"}
          className="ml-auto h-8 cursor-pointer rounded-md border border-line px-3 text-[12px] font-semibold text-[#b42318] hover:bg-[#fdecec] disabled:cursor-default disabled:opacity-40"
          onClick={() => {
            onChange(null);
            onDone();
          }}
        >
          지우기
        </button>
        <button type="button" className="h-8 cursor-pointer rounded-md bg-brand-navy px-4 text-[12px] font-bold text-white hover:bg-brand-navy-hover" onClick={() => (typedFrom || typedTo ? applyTyped() : onDone())}>
          적용
        </button>
      </div>
    </div>
  );
}

/** [오전|오후] + 숫자 칸. 숫자만 적는다 (9 → 9:00, 930 → 9:30, 1130 → 11:30) */
function ClockBox({
  half,
  onHalf,
  value,
  onChange,
  label,
  placeholder,
  onEnter,
}: {
  half: Half;
  onHalf: (h: Half) => void;
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
  onEnter?: () => void;
}) {
  const seg = (h: Half, text: string) => (
    <button
      type="button"
      onClick={() => onHalf(h)}
      aria-pressed={half === h}
      className={`cursor-pointer px-1.5 text-[11.5px] font-semibold ${half === h ? "bg-brand-navy text-white" : "text-muted hover:bg-brand-sky-pale"}`}
    >
      {text}
    </button>
  );
  return (
    <span className="inline-flex h-8 items-stretch overflow-hidden rounded-md border border-line focus-within:border-brand-sky">
      {seg("am", "오전")}
      {seg("pm", "오후")}
      <input
        className="w-[52px] border-l border-line px-1 text-center text-[13px] tabular-nums outline-none placeholder:text-faint"
        value={value}
        placeholder={placeholder}
        inputMode="numeric"
        maxLength={4}
        aria-label={label}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
      />
    </span>
  );
}

/** 대기 목록·결과에서 쓰는 작은 표시 */
export function WindowBadge({ value, source }: { value: TimeWindow | null; source: WindowSource | null }) {
  if (isFree(value)) return null;
  return (
    <span className={badge.info} title={source ? `배송 희망 시간 (${WINDOW_SOURCE_LABEL[source]})` : "배송 희망 시간"}>
      배송 희망 {windowText(value)}
    </span>
  );
}
