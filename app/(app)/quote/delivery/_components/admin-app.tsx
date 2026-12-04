"use client";

import { useEffect, useRef, useState } from "react";
import { loadLinkDates } from "../link-actions";
import { weekdayName } from "../_lib/notes";
import { LinkAdmin } from "./link-admin";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const dayLabel = (d: string) => `${md(d)} (${weekdayName(d)})`;

/**
 * 관리자 모드 화면. 열면 오늘 링크가 있으면 오늘, 없으면 링크가 있는 가장 가까운 날짜로 연다.
 * 링크가 있는 날짜는 버튼으로 보여 주고, 다른 날짜는 달력으로 고른다.
 */
export function AdminApp({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [dates, setDates] = useState<{ date: string; count: number }[]>([]);
  // 사람이 날짜를 직접 골랐는지 (고른 뒤에는 자동으로 옮기지 않는다)
  const picked = useRef(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      loadLinkDates()
        .then((r) => {
          if (!alive || !r.ok) return;
          setDates(r.dates);
          // 처음 한 번만: 사람이 날짜를 고르기 전이면 맞는 날짜로 옮긴다
          if (!picked.current && r.dates.length && !r.dates.some((d) => d.date === today)) setDate(r.dates[0].date);
          picked.current = true;
        })
        .catch(() => {});
    void load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [today]);

  const choose = (d: string) => {
    picked.current = true;
    setDate(d);
  };

  return (
    <LinkAdmin
      date={date}
      dateLabel={dayLabel(date)}
      vehicles={null}
      stopById={{}}
      departOf={{}}
      departMin={8 * 60}
      fill
      dateSlot={
        <span className="flex flex-wrap items-center gap-2">
          관리자 모드
          {dates.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => choose(d.date)}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[13px] font-semibold ${
                d.date === date ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink hover:border-brand-sky"
              }`}
            >
              {d.date === today ? "오늘" : md(d.date)}({weekdayName(d.date)}) {d.count}노선
            </button>
          ))}
          <input
            type="date"
            className="rounded-md border border-line px-2 py-1 text-[13px] font-normal"
            value={date}
            onChange={(e) => e.target.value && choose(e.target.value)}
            aria-label="다른 날짜"
            title="다른 날짜"
          />
        </span>
      }
    />
  );
}
