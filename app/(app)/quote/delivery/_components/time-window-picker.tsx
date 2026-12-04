"use client";

import { useState } from "react";
import { isFree, WINDOW_SOURCE_LABEL, windowLabel, type TimeWindow, type WindowSource } from "../_lib/time-window";
import { badge, btn, input } from "./ui";

/** 06:00 ~ 20:00, 30분 단위 */
const TIMES = Array.from({ length: (20 - 6) * 2 + 1 }, (_, i) => 6 * 60 + i * 30);
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const PRESETS: { label: string; w: TimeWindow }[] = [
  { label: "오전", w: { from: null, to: 12 * 60 } },
  { label: "오후", w: { from: 12 * 60, to: null } },
  { label: "~10시", w: { from: null, to: 10 * 60 } },
  { label: "10~12시", w: { from: 10 * 60, to: 12 * 60 } },
  { label: "13~15시", w: { from: 13 * 60, to: 15 * 60 } },
  { label: "15시~", w: { from: 15 * 60, to: null } },
];

/**
 * 배송지 약속 시간대. 엑셀·메모에 있으면 그 값을 보여 주고, 없거나 전화로 바뀌면 여기서 정한다.
 * onChange(null) 은 직접 정한 값을 지우고 엑셀·메모 값으로 돌아간다.
 */
export function TimeWindowPicker({
  name,
  value,
  source,
  sheetValue,
  onChange,
  freeLabel = "시간 정하기",
  lateMin = 0,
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
}) {
  const [open, setOpen] = useState(false);
  const free = isFree(value);
  const w = value ?? { from: null, to: null };
  const set = (next: TimeWindow) => onChange(next.from != null && next.to != null && next.from > next.to ? { from: next.to, to: next.from } : next);

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${name} 약속 시간: ${windowLabel(value)}`}
        className={`inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[11.5px] font-semibold ${
          free
            ? "border-dashed border-line text-faint hover:border-brand-sky hover:text-brand-navy"
            : lateMin > 0
              ? "border-[#f3b4b4] bg-[#fde8e8] text-[#b42318]"
              : "border-brand-sky bg-brand-sky-pale text-brand-navy"
        }`}
        title={source ? `약속 시간 (${WINDOW_SOURCE_LABEL[source]})` : "약속 시간 정하기"}
      >
        {free ? freeLabel : `약속 ${windowLabel(value)}`}
        {!free && lateMin > 0 && <span>· {lateMin}분 늦음</span>}
        {!free && lateMin <= 0 && source && <span className="font-normal text-muted">· {WINDOW_SOURCE_LABEL[source]}</span>}
      </button>
      {open && (
        <span className="mt-1 flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-white p-2 text-[12px] shadow-sm">
          <select className={`${input} px-1 py-0.5 text-[12px]`} value={w.from ?? ""} onChange={(e) => set({ ...w, from: e.target.value ? Number(e.target.value) : null })} aria-label={`${name} 부터`}>
            <option value="">처음부터</option>
            {TIMES.map((t) => (
              <option key={t} value={t}>
                {hhmm(t)}
              </option>
            ))}
          </select>
          ~
          <select className={`${input} px-1 py-0.5 text-[12px]`} value={w.to ?? ""} onChange={(e) => set({ ...w, to: e.target.value ? Number(e.target.value) : null })} aria-label={`${name} 까지`}>
            <option value="">끝까지</option>
            {TIMES.map((t) => (
              <option key={t} value={t}>
                {hhmm(t)}
              </option>
            ))}
          </select>
          {PRESETS.map((p) => (
            <button key={p.label} type="button" className={btn.small} onClick={() => set(p.w)}>
              {p.label}
            </button>
          ))}
          <button type="button" className={btn.small} onClick={() => onChange({ from: null, to: null })}>
            무관
          </button>
          {source === "manual" && sheetValue && (
            <button type="button" className={btn.small} onClick={() => onChange(null)} title="직접 정한 값을 지우고 엑셀·메모 값으로">
              엑셀 값({windowLabel(sheetValue)})으로
            </button>
          )}
          {source === "manual" && !sheetValue && !free && (
            <button type="button" className={btn.small} onClick={() => onChange(null)}>
              지우기
            </button>
          )}
          <button type="button" className={`${btn.small} ml-auto`} onClick={() => setOpen(false)}>
            닫기
          </button>
        </span>
      )}
    </span>
  );
}

/** 대기 목록·결과에서 쓰는 작은 표시 */
export function WindowBadge({ value, source }: { value: TimeWindow | null; source: WindowSource | null }) {
  if (isFree(value)) return null;
  return (
    <span className={badge.info} title={source ? `약속 시간 (${WINDOW_SOURCE_LABEL[source]})` : "약속 시간"}>
      {windowLabel(value)}
    </span>
  );
}
