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
 * 시계 · 날짜 블록(2026-12-08 담당자 요청: 제목 줄에서 빼서 환율 카드 오른쪽, 오늘 배차 카드 위 칸에. 더 예쁘게).
 * 환율 카드와 같은 흰 카드 · 같은 높이. 왼쪽 작은 바늘 시계 · '서울 · 요일' · 큰 시:분, 오른쪽 달력 모양(월 띠 · 큰 날짜).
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
  // "2026년 12월 8일 화요일" → 연도 · 월 · 일 · 요일
  const [year = "", month = "", day = "", weekday = ""] = dateLabel.split(" ");
  const ampm = t.h < 12 ? "오전" : "오후";
  return (
    <section
      aria-label={`지금 서울 ${pad(t.h)}시 ${pad(t.m)}분, ${dateLabel}`}
      className="home-reveal relative flex min-w-0 items-center gap-3.5 overflow-hidden rounded-2xl border border-[#e4e8f0] bg-gradient-to-r from-white via-white to-[#f2f7fd] px-5 py-[clamp(12px,calc((100dvh_-_730px)/16_+_12px),17px)] shadow-[0_1px_2px_rgba(16,24,64,0.04),0_10px_28px_-22px_rgba(16,24,64,0.22)]"
    >
      <AnalogClock h={t.h} m={t.m} />
      <span className="min-w-0" aria-hidden="true">
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-faint">
          서울
          <span className="size-1 rounded-full bg-[#c9d1de]" />
          {year}
          <span className="font-bold text-brand-navy">{weekday}</span>
        </span>
        <span className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-[26px] leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">
            {pad(t.h)}
            <span className="mx-[1px] animate-pulse text-brand-sky">:</span>
            {pad(t.m)}
          </span>
          <span className="text-[11.5px] font-semibold text-faint">{ampm}</span>
        </span>
      </span>
      {/* 달력 모양: 위 띠에 월, 아래 큰 날짜(환율 카드와 같은 높이가 되게 작게) */}
      <span className="ml-auto flex w-[46px] flex-none flex-col overflow-hidden rounded-lg border border-[#dbe3ef] bg-white text-center shadow-[0_2px_6px_-3px_rgba(31,42,97,0.25)]" aria-hidden="true">
        <span className="bg-brand-navy text-[10px] leading-[15px] font-bold text-white">{month}</span>
        <span className="text-[18px] leading-[26px] font-extrabold text-ink tabular-nums">{day.replace("일", "")}</span>
      </span>
    </section>
  );
}

/** 작은 바늘 시계(서울 시 · 분) */
function AnalogClock({ h, m }: { h: number; m: number }) {
  const hourDeg = ((h % 12) + m / 60) * 30;
  const minDeg = m * 6;
  return (
    <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true" className="flex-none">
      <circle cx="21" cy="21" r="19" fill="#eef4fb" stroke="#d6e2f0" strokeWidth="1.2" />
      {[0, 90, 180, 270].map((deg) => (
        <line key={deg} x1="21" y1="5" x2="21" y2="8" stroke="#9fb0c8" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${deg} 21 21)`} />
      ))}
      <line x1="21" y1="21" x2="21" y2="12" stroke="var(--color-brand-navy)" strokeWidth="2.6" strokeLinecap="round" transform={`rotate(${hourDeg} 21 21)`} />
      <line x1="21" y1="21" x2="21" y2="8.5" stroke="var(--color-brand-sky)" strokeWidth="1.8" strokeLinecap="round" transform={`rotate(${minDeg} 21 21)`} />
      <circle cx="21" cy="21" r="2" fill="var(--color-brand-navy)" />
    </svg>
  );
}
