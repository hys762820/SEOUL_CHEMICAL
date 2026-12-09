"use client";

// 제목 줄 날짜 · 시각(서울): '12월 9일 수요일 | 15:37'(2026-12-09 다시 디자인). 예전 한 줄 시계(HeaderClock)도 아래에 남아 있다.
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
  // 2026-12-09 담당자 요청: 더 깔끔하게. [월 일 요일] + 흰 알약 [시계 · 오후 · 4:00](12시간 표기)
  return (
    <p className="flex items-center gap-3.5 whitespace-nowrap" aria-label={`${dateLabel}, 서울 ${pad(t.h)}시 ${pad(t.m)}분`}>
      <span className="text-[26px] leading-none font-extrabold tracking-[-0.04em] text-ink" aria-hidden="true">
        {month} {day}
        <span className="ml-2 text-brand-navy">{weekday}</span>
      </span>
      {/* 시각: 숫자만 덩그러니 두지 않고 흰 알약 안에 시계 그림 · 오전/오후 · 시:분(12시간)으로(2026-12-09 담당자 요청) */}
      <span className="inline-flex h-9 items-center gap-2 rounded-full bg-white pr-3.5 pl-2 shadow-[0_1px_2px_rgba(16,24,64,0.06)] ring-1 ring-[#e1e7f0]" aria-hidden="true">
        <span className="grid size-6 place-items-center rounded-full bg-[#eef2f9] text-brand-navy">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </span>
        <span className="text-[12.5px] font-semibold text-muted">{t.h < 12 ? "오전" : "오후"}</span>
        <span className="text-[17px] leading-none font-bold tracking-[-0.02em] text-ink tabular-nums">
          {t.h % 12 === 0 ? 12 : t.h % 12}:{pad(t.m)}
        </span>
      </span>
    </p>
  );
}
