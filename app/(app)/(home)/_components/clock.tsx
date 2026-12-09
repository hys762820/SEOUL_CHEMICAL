"use client";

// 제목 '오늘의 브리핑' 옆 한 줄 시계(서울): 시계 아이콘 · '서울 19:04' | 날짜(2026-12-06 담당자가 준 그림대로).
// 처음 글자는 서버가 준 시·분으로 그리고(화면이 어긋나지 않게), 브라우저에서 1초마다 다시 읽어 분이 바뀌면 고친다.

import { useEffect, useState } from "react";

function seoulNow(): { h: number; m: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return { h: Number(p.hour), m: Number(p.minute) };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function HeaderClock({ initial, dateLabel }: { initial: { h: number; m: number }; dateLabel: string }) {
  const [t, setT] = useState(initial);
  useEffect(() => {
    const tick = () => setT((prev) => {
      const next = seoulNow();
      return next.h === prev.h && next.m === prev.m ? prev : next;
    });
    const first = requestAnimationFrame(tick);
    const id = setInterval(tick, 1_000);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(id);
    };
  }, []);
  return (
    <p className="flex items-center gap-2.5 text-[13px] text-muted">
      <span className="sr-only">{`지금 서울 ${pad(t.h)}시 ${pad(t.m)}분, ${dateLabel}`}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-faint">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      <span aria-hidden="true">
        서울 <b className="font-bold text-ink tabular-nums">{pad(t.h)}:{pad(t.m)}</b>
      </span>
      <span className="h-3 w-px bg-line" aria-hidden="true" />
      <span aria-hidden="true" className="whitespace-nowrap">{dateLabel}</span>
    </p>
  );
}

/**
 * 제목 줄의 날짜 · 시각(2026-12-09 담당자 요청: '오늘의 브리핑' 자리에). 큰 글씨로 '12월 9일 수요일', 옆에 시계 그림 · '오전 10:40'.
 * 처음 글자는 서버가 준 시 · 분으로 그리고, 브라우저에서 1초마다 다시 읽어 분이 바뀌면 고친다.
 */
export function HeaderDateTime({ initial, dateLabel }: { initial: { h: number; m: number }; dateLabel: string }) {
  const [t, setT] = useState(initial);
  useEffect(() => {
    const tick = () => setT((prev) => {
      const next = seoulNow();
      return next.h === prev.h && next.m === prev.m ? prev : next;
    });
    const first = requestAnimationFrame(tick);
    const id = setInterval(tick, 1_000);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(id);
    };
  }, []);
  // "2026년 12월 9일 수요일" → 월 · 일 · 요일
  const [, month = "", day = "", weekday = ""] = dateLabel.split(" ");
  return (
    <p className="flex items-baseline gap-3 whitespace-nowrap" aria-label={`${dateLabel}, 서울 ${pad(t.h)}시 ${pad(t.m)}분`}>
      <span className="text-[24px] leading-tight font-extrabold tracking-[-0.035em] text-ink" aria-hidden="true">
        {month} {day} <span className="text-brand-navy">{weekday}</span>
      </span>
      <span className="flex items-center gap-1.5 text-[15px] font-semibold text-muted tabular-nums" aria-hidden="true">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="self-center text-faint">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
        {t.h < 12 ? "오전" : "오후"} <b className="font-bold text-ink">{pad(t.h)}:{pad(t.m)}</b>
      </span>
    </p>
  );
}
