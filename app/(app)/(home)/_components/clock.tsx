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
 * 시계 · 날짜 블록(2026-12-08 담당자 요청: 대시보드에 어울리게). 관세환율 칸과 같은 모양 · 같은 글자로 두 칸:
 *   [시계 그림 · '서울 시각' / 오전·오후 | 큰 시:분]  [달력 그림 · '오늘' / 요일 | 큰 월 · 일, 아래 연도]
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
  const cell = "flex min-w-0 items-center gap-2.5 px-4 py-[clamp(12px,calc((100dvh_-_730px)/16_+_12px),17px)]";
  return (
    <section
      aria-label={`지금 서울 ${pad(t.h)}시 ${pad(t.m)}분, ${dateLabel}`}
      className="home-reveal grid min-w-0 grid-cols-2 overflow-hidden rounded-2xl border border-[#e4e8f0] bg-white shadow-[0_1px_2px_rgba(16,24,64,0.04),0_10px_28px_-22px_rgba(16,24,64,0.22)]"
    >
      <div className={cell} aria-hidden="true">
        <CellIcon>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </CellIcon>
        <span className="min-w-0">
          <span className="block text-[14px] leading-tight font-bold text-ink">서울 시각</span>
          <span className="mt-0.5 block text-[11.5px] text-faint">{t.h < 12 ? "오전" : "오후"}</span>
        </span>
        <span className="ml-auto text-[20px] leading-none font-bold tracking-[-0.025em] text-ink tabular-nums">
          {pad(t.h)}:{pad(t.m)}
        </span>
      </div>
      <div className={`${cell} border-l border-line-soft`} aria-hidden="true">
        <CellIcon>
          <rect x="4" y="5.5" width="16" height="14" rx="1.5" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        </CellIcon>
        <span className="min-w-0">
          <span className="block text-[14px] leading-tight font-bold text-ink">오늘</span>
          <span className="mt-0.5 block text-[11.5px] text-faint">{weekday}</span>
        </span>
        <span className="ml-auto text-right">
          <span className="block text-[20px] leading-none font-bold tracking-[-0.025em] whitespace-nowrap text-ink tabular-nums">
            {month.replace("월", "")}
            <span className="mx-0.5 text-[11.5px] font-semibold text-faint">월</span>
            {day.replace("일", "")}
            <span className="ml-0.5 text-[11.5px] font-semibold text-faint">일</span>
          </span>
          <span className="mt-1.5 block text-[11.5px] font-semibold text-faint tabular-nums">{year}</span>
        </span>
      </div>
    </section>
  );
}

/** 칸 왼쪽 작은 그림(환율 칸의 국기 자리, 남색 선 그림) */
function CellIcon({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-[23px] w-[34px] flex-none items-center justify-center text-brand-navy">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}
