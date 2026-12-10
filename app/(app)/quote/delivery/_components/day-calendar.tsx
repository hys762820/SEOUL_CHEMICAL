"use client";

import { useState } from "react";

/** 달력 날짜 표시: 확정된 배차 (링크를 보냈든 안 보냈든) · 배송 완료 · 지난 날짜인데 안 끝남 */
export type DayMark = "locked" | "ended" | "late";

export const DAY_MARKS: Record<DayMark, { label: string; cell: string; dot: string }> = {
  locked: { label: "확정된 배차", cell: "bg-[#e3f4e8] text-[#1e7a3c] font-bold", dot: "bg-[#2f9e44]" },
  ended: { label: "배송 완료", cell: "bg-[#eef0f3] text-[#5b6472]", dot: "bg-[#9aa3ae]" },
  late: { label: "안 끝남 (지난 날짜)", cell: "bg-[#fdecea] text-[#b42318] font-bold", dot: "bg-[#e03131]" },
};

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * 한 달 달력. 표시가 있는 날짜는 색으로 칠한다 (아래 설명 줄).
 * 날짜 문자열은 YYYY-MM-DD (서울 날짜).
 */
export function DayCalendar({ today, value, marks, onPick, minDate }: { today: string; value: string; marks: Record<string, DayMark>; onPick: (date: string) => void; /** 이보다 앞 날짜는 못 고름 (배차 화면: 오늘부터) */ minDate?: string }) {
  const start = value || today;
  const [ym, setYm] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) });
  const first = new Date(Date.UTC(ym.y, ym.m - 1, 1));
  const days = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
  const blank = first.getUTCDay();
  const move = (d: number) => setYm(({ y, m }) => (m + d < 1 ? { y: y - 1, m: 12 } : m + d > 12 ? { y: y + 1, m: 1 } : { y, m: m + d }));
  const used = new Set(Object.values(marks));

  return (
    <div className="w-[300px] select-none">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => move(-1)} className="cursor-pointer rounded-md px-2.5 py-1 text-[15px] text-muted hover:bg-canvas hover:text-ink" aria-label="이전 달">
          ‹
        </button>
        <b className="text-[15px] text-ink">
          {ym.y}년 {ym.m}월
        </b>
        <button type="button" onClick={() => move(1)} className="cursor-pointer rounded-md px-2.5 py-1 text-[15px] text-muted hover:bg-canvas hover:text-ink" aria-label="다음 달">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[12px] text-muted">
        {WEEK.map((w, i) => (
          <span key={w} className={`py-1 ${i === 0 ? "text-[#c92a2a]" : i === 6 ? "text-[#1c5fb8]" : ""}`}>
            {w}
          </span>
        ))}
        {Array.from({ length: blank }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = `${ym.y}-${pad(ym.m)}-${pad(i + 1)}`;
          const mark = marks[date];
          const picked = date === value;
          const off = !!minDate && date < minDate;
          return (
            <button
              key={date}
              type="button"
              disabled={off}
              onClick={() => onPick(date)}
              title={mark ? DAY_MARKS[mark].label : undefined}
              className={`h-9 cursor-pointer rounded-md text-[13.5px] tabular-nums disabled:cursor-default disabled:opacity-35 disabled:hover:ring-0 hover:ring-2 hover:ring-[#1f3a5f]/30 ${mark ? DAY_MARKS[mark].cell : "text-ink"} ${
                picked ? "ring-2 ring-[#1f3a5f]" : date === today ? "ring-1 ring-[#1f3a5f]/50" : ""
              }`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      {/* 설명: 이 달력에 나온 색만 */}
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-line-soft pt-2 text-[12px] text-muted">
        {(Object.keys(DAY_MARKS) as DayMark[])
          .filter((k) => used.has(k))
          .map((k) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span className={`size-2 rounded-full ${DAY_MARKS[k].dot}`} aria-hidden />
              {DAY_MARKS[k].label}
            </span>
          ))}
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-sm ring-1 ring-[#1f3a5f]/50" aria-hidden />
          오늘
        </span>
      </div>
    </div>
  );
}
