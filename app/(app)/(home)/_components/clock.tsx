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
 * 시계 · 날짜 블록(2026-12-08 담당자 요청: 제목 줄에서 빼서 환율 카드 오른쪽, 오늘 배차 카드 위 칸에).
 * 환율 카드와 같은 흰 카드 · 같은 높이. 왼쪽 시계 아이콘 · '서울' · 큰 시:분, 오른쪽 월 · 일과 연도 · 요일.
 */
export function ClockCard({ initial, dateLabel }: { initial: { h: number; m: number }; dateLabel: string }) {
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
  // "2026년 12월 8일 화요일" → 연도 · 월일 · 요일
  const [year = "", month = "", day = "", weekday = ""] = dateLabel.split(" ");
  return (
    <section
      aria-label={`지금 서울 ${pad(t.h)}시 ${pad(t.m)}분, ${dateLabel}`}
      className="home-reveal flex min-w-0 items-center gap-3.5 rounded-2xl border border-[#e4e8f0] bg-white px-5 py-[clamp(12px,calc((100dvh_-_730px)/16_+_12px),17px)] shadow-[0_1px_2px_rgba(16,24,64,0.04),0_10px_28px_-22px_rgba(16,24,64,0.22)]"
    >
      <span className="flex size-9 flex-none items-center justify-center rounded-full bg-[#eef4fb] text-brand-navy" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </span>
      <span className="min-w-0" aria-hidden="true">
        <span className="block text-[11.5px] font-semibold text-faint">서울</span>
        <span className="block text-[24px] leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">
          {pad(t.h)}
          <span className="animate-pulse">:</span>
          {pad(t.m)}
        </span>
      </span>
      <span className="ml-auto text-right" aria-hidden="true">
        <span className="block text-[15px] leading-tight font-bold whitespace-nowrap text-ink">
          {month} {day}
        </span>
        <span className="mt-0.5 block text-[11.5px] whitespace-nowrap text-faint">
          {year} · <b className="font-semibold text-brand-navy">{weekday}</b>
        </span>
      </span>
    </section>
  );
}
