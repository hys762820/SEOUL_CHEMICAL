"use client";

// 배송 시간대 줄(오늘 배차 카드 맨 아래 한 줄, 2026-12-06 담당자가 준 그림대로): '배송 시간대' · 시작 시각 · 선 · 끝 시각 · '배송지별 시간 보기 ›'. 기본 08:00~18:00.
//   - 지금까지 지난 시간만큼 선이 하늘색으로 차오른다. '지금'은 선 위의 작은 트럭(남색 동그라미, 마우스를 올리면 시각)으로, 1분마다 움직인다.
//   - 곳마다 시각 자리에 점(끝남 하늘 · 못 함 빨강 · 남음 흰 점). 다음 배송 점은 크게, 물결이 퍼진다.
//   - 점에 마우스를 올리면(또는 키보드로 가면) 말풍선: 시각 · 곳 · 상태.
// '지금'은 브라우저에서 계산한다(서버와 시각이 달라 화면이 어긋나지 않게).

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DeliveryStop } from "../_lib/preview";
import { styles } from "./motion-classes";

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

function seoulNowMin(): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return Number(p.hour) * 60 + Number(p.minute);
}

const STATUS = {
  done: { label: "배송 끝남", dot: "size-[10px] bg-brand-sky", tag: "bg-brand-sky-pale text-brand-sky" },
  failed: { label: "배송 못 함", dot: "size-[10px] bg-[#e0453b]", tag: "bg-[#fdecea] text-[#c0362c]" },
  pending: { label: "배송 전", dot: "size-[10px] border-2 border-[#b9c4d6] bg-white", tag: "bg-[#f1f3f7] text-muted" },
} as const;

export function DeliveryTimeline({ stops, href }: { stops: DeliveryStop[]; href: string }) {
  const [now, setNow] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(seoulNowMin());
    const first = requestAnimationFrame(tick);
    const id = setInterval(tick, 60_000);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(id);
    };
  }, []);

  const times = stops.map((s) => toMin(s.time));
  const start = Math.min(8 * 60, ...times.map((t) => Math.floor(t / 60) * 60));
  const end = Math.max(18 * 60, ...times.map((t) => Math.ceil(t / 60) * 60));
  const pct = (min: number) => ((Math.min(Math.max(min, start), end) - start) / (end - start)) * 100;
  const next = stops.findIndex((s) => s.status === "pending");

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft pt-3.5 text-[11.5px] text-faint tabular-nums">
      <span className="text-[12.5px] font-bold text-ink">배송 시간대</span>
      <span className="flex min-w-[180px] flex-1 items-center gap-2.5">
        <span>{toHHMM(start)}</span>
        <span className="relative h-6 min-w-0 flex-1">
          {/* 바탕 선 + 지금까지 지난 시간(하늘색으로 차오름) */}
          <span className="absolute inset-x-0 top-[10.5px] h-[3px] rounded-full bg-[#e4eaf3]" aria-hidden="true" />
          <span
            className="absolute left-0 top-[10.5px] h-[3px] rounded-full bg-[linear-gradient(90deg,#bfe3f4,#1c96cc)]"
            style={{ width: now === null ? "0%" : `${pct(now)}%`, transition: "width 1.2s cubic-bezier(0.2,0.7,0.2,1)" }}
            aria-hidden="true"
          />
          {now !== null && now >= start && now <= end && (
            <span
              className={`absolute top-[3px] grid size-[18px] -translate-x-1/2 place-items-center rounded-full bg-brand-navy text-white ring-2 ring-white ${styles.pulseSky}`}
              style={{ left: `${pct(now)}%` }}
              title={`지금 ${toHHMM(now)}`}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" />
                <circle cx="7" cy="17.5" r="1.8" />
                <circle cx="17" cy="17.5" r="1.8" />
              </svg>
            </span>
          )}
          {/* 곳 점: 마우스를 올리면 시각 · 곳 · 상태 */}
          {stops.map((s, i) => {
            const isNext = i === next;
            const st = STATUS[s.status];
            return (
              <button
                key={`${s.time}-${s.place}`}
                type="button"
                aria-label={`${s.time} ${s.place} ${st.label}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="absolute top-3 grid size-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                style={{ left: `${pct(toMin(s.time))}%` }}
              >
                <span
                  className={`rounded-full transition-transform duration-150 ${hover === i ? "scale-125" : ""} ${
                    isNext ? `size-[13px] border-[3px] border-brand-sky bg-white ${styles.pulseSky}` : st.dot
                  }`}
                />
                {hover === i && (
                  <span className={`pointer-events-none absolute bottom-[24px] left-1/2 z-20 min-w-[132px] rounded-lg border border-line bg-white px-2.5 py-1.5 text-left shadow-[0_8px_24px_rgba(31,42,97,0.14)] ${styles.pop}`}>
                    <span className="block text-[11px] font-bold text-faint tabular-nums">
                      {s.time}
                      {isNext ? " · 다음 배송" : ""}
                    </span>
                    <span className="block truncate text-[12.5px] font-bold text-ink">{s.place}</span>
                    <span className={`mt-1 inline-block rounded px-1.5 text-[10.5px] leading-[17px] font-bold ${st.tag}`}>{st.label}</span>
                  </span>
                )}
              </button>
            );
          })}
        </span>
        <span>{toHHMM(end)}</span>
      </span>
      <Link href={href} className="ml-auto font-semibold whitespace-nowrap text-brand-navy hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky">
        배송지별 시간 보기 ›
      </Link>
    </div>
  );
}
