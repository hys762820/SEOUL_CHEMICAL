"use client";

// 배송 시간대 줄(맨 위 날씨 시간대 줄과 같은 모양). 기본 08:00~18:00, 2시간 눈금.
//   - 지금까지 지난 시간만큼 선이 하늘색으로 차오른다. '지금'은 선 위의 트럭(남색 동그라미)으로, 1분마다 움직인다.
//   - 곳마다 시각 자리에 점(끝남 하늘 · 못 함 빨강 · 남음 흰 점). 다음 배송 점은 크게, 물결이 퍼진다.
//   - 점에 마우스를 올리면(또는 키보드로 가면) 말풍선: 시각 · 곳 · 상태.
// '지금'은 브라우저에서 계산한다(서버와 시각이 달라 화면이 어긋나지 않게).

import { useEffect, useState } from "react";
import type { DeliveryStop } from "../_lib/preview";
import { LEFT_COL } from "./delivery-layout";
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
  done: { label: "배송 끝남", dot: "size-[12px] bg-brand-sky", tag: "bg-brand-sky-pale text-brand-sky" },
  failed: { label: "배송 못 함", dot: "size-[12px] bg-[#e0453b]", tag: "bg-[#fdecea] text-[#c0362c]" },
  pending: { label: "배송 전", dot: "size-[12px] border-2 border-[#b9c4d6] bg-white", tag: "bg-[#f1f3f7] text-muted" },
} as const;

export function DeliveryTimeline({ stops }: { stops: DeliveryStop[] }) {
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
  const start = Math.min(8 * 60, ...times.map((t) => Math.floor(t / 120) * 120));
  const end = Math.max(18 * 60, ...times.map((t) => Math.ceil(t / 120) * 120));
  const pct = (min: number) => ((Math.min(Math.max(min, start), end) - start) / (end - start)) * 100;
  const ticks = Array.from({ length: (end - start) / 120 + 1 }, (_, i) => start + i * 120);
  const next = stops.findIndex((s) => s.status === "pending");
  const nextStop = next >= 0 ? stops[next] : null;

  return (
    // 왼쪽 칸(이름 · 다음 배송 · 범례)과 오른쪽 시간 줄. 왼쪽 칸 너비는 위 줄의 진행 원 칸(LEFT_COL)과 같아 세로로 줄이 맞는다(2026-12-06).
    <div className="flex items-center gap-6 max-[720px]:flex-col max-[720px]:items-stretch">
      <div className={`${LEFT_COL} text-[12px] text-muted`}>
        <p className="text-[12.5px] font-bold text-ink">배송 시간대</p>
        {nextStop ? (
          <p className="mt-0.5 truncate font-semibold text-brand-navy" title={`${nextStop.time} ${nextStop.place}`}>
            다음 <b className="tabular-nums">{nextStop.time}</b> · {nextStop.place}
          </p>
        ) : (
          stops.length === 0 && <p className="mt-0.5 truncate text-[11.5px] text-faint">곳별 시각은 배차 화면에서</p>
        )}
        {/* 점이 있을 때만 범례를 보인다(점이 없으면 뜻 없는 범례가 남아 지저분함) */}
        {stops.length > 0 && (
          <p className="mt-1 flex gap-3 text-[11.5px]">
            <Key className="bg-brand-sky">끝남</Key>
            <Key className="bg-[#e0453b]">못 함</Key>
            <Key className="border-2 border-[#b9c4d6] bg-white">남음</Key>
          </p>
        )}
      </div>

      <div className="relative z-10 mx-4 mt-2 h-12 min-w-0 flex-1">
        {/* 바탕 선 + 지금까지 지난 시간(하늘색으로 차오름) */}
        <span className="absolute inset-x-0 top-[18px] h-[3px] rounded-full bg-[#e4eaf3]" aria-hidden="true" />
        <span
          className="absolute left-0 top-[18px] h-[3px] rounded-full bg-[linear-gradient(90deg,#bfe3f4,#1c96cc)]"
          style={{ width: now === null ? "0%" : `${pct(now)}%`, transition: "width 1.2s cubic-bezier(0.2,0.7,0.2,1)" }}
          aria-hidden="true"
        />

        {/* 지금 */}
        {now !== null && now >= start && now <= end && (
          // 지금 자리: 선 위를 달리는 트럭(남색 동그라미) + 위에 '지금 HH:mm'
          <span className="pointer-events-none absolute top-0 -translate-x-1/2" style={{ left: `${pct(now)}%` }} title={`지금 ${toHHMM(now)}`}>
            <span className="absolute -top-[13px] left-1/2 -translate-x-1/2 text-[10.5px] font-bold whitespace-nowrap text-brand-navy tabular-nums">지금 {toHHMM(now)}</span>
            <span className={`absolute top-[8.5px] left-1/2 grid size-[22px] -translate-x-1/2 place-items-center rounded-full bg-brand-navy text-white ring-2 ring-white ${styles.pulseSky}`}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" />
                <circle cx="7" cy="17.5" r="1.8" />
                <circle cx="17" cy="17.5" r="1.8" />
              </svg>
            </span>
          </span>
        )}

        {/* 곳 점 */}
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
              className="absolute top-[19.5px] grid size-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
              style={{ left: `${pct(toMin(s.time))}%` }}
            >
              <span
                className={`rounded-full transition-transform duration-150 ${hover === i ? "scale-125" : ""} ${
                  isNext ? `size-[16px] border-[3px] border-brand-sky bg-white ${styles.pulseSky}` : st.dot
                }`}
              />
              {hover === i && (
                <span className={`pointer-events-none absolute bottom-[26px] left-1/2 z-20 min-w-[132px] rounded-lg border border-line bg-white px-2.5 py-1.5 text-left shadow-[0_8px_24px_rgba(31,42,97,0.14)] ${styles.pop}`}>
                  <span className="block text-[11px] font-bold text-faint tabular-nums">{s.time}{isNext ? " · 다음 배송" : ""}</span>
                  <span className="block truncate text-[12.5px] font-bold text-ink">{s.place}</span>
                  <span className={`mt-1 inline-block rounded px-1.5 text-[10.5px] leading-[17px] font-bold ${st.tag}`}>{st.label}</span>
                </span>
              )}
            </button>
          );
        })}

        {/* 시각 눈금 */}
        {ticks.map((t) => (
          <span key={t} className="absolute top-[31px] -translate-x-1/2 text-[11.5px] text-faint tabular-nums" style={{ left: `${pct(t)}%` }}>
            {toHHMM(t)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Key({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full ${className}`} aria-hidden="true" />
      {children}
    </span>
  );
}
