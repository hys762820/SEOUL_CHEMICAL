"use client";

// 배송 시간대(오늘 배차 카드). 2026-12-09 담당자 요청으로 다시 디자인: 깔끔하게.
//   - 위 줄: '배송 시간대' · 범례(완료 · 실패 · 다음 · 남음) · '배송지별 시간 보기 ›'
//   - 아래: 2px 선 위에 곳마다 작은 점(완료 남색 · 실패 분홍 · 남음 옅은 회색, 다음 배송 연두), 선 아래 2시간마다 시각 눈금.
//   - 지금: 얇은 남색 세로선과 그 위 작은 시각(1분마다 움직임). 지난 시간만큼 선이 옅은 남색으로 차오른다.
//   - 점에 마우스를 올리면(또는 키보드로 가면) 말풍선: 시각 · 곳 · 상태.
// '지금'은 브라우저에서 계산한다(서버와 시각이 달라 화면이 어긋나지 않게).

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DeliveryStop } from "../_lib/preview";
import { DELIVERY_COLOR as C, DELIVERY_TAG as TAG } from "./delivery-colors";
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

/** 점 색(카드의 원형 진행과 같은 색): 완료 남색 · 실패 분홍 · 남음 옅은 회색 작은 점(흰 동그라미 없음). 다음 배송은 연두 */
const STATUS = {
  done: { label: "배송완료", color: C.done, tag: TAG.done },
  failed: { label: "배송실패", color: C.failed, tag: TAG.failed },
  pending: { label: "배송 전", color: C.pending, tag: TAG.pending },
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
  // 2시간마다 눈금(시작 · 끝 포함)
  const ticks: number[] = [];
  for (let m = start; m <= end; m += 120) ticks.push(m);
  const nowIn = now !== null && now >= start && now <= end;

  return (
    <div className="text-[11.5px] text-faint tabular-nums">
      <div className="flex items-center gap-3">
        <span className="text-[12.5px] font-bold text-ink">배송 시간대</span>
        {/* 점 색 설명: 늘 보이면 거슬려서(2026-12-09 담당자 요청) 작은 ⓘ 에 마우스를 올리거나 누를 때만 */}
        <span className="group/legend relative flex items-center">
          <button type="button" aria-label="점 색 설명" className="grid size-5 cursor-help place-items-center rounded-full text-[#a3adbf] hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5M12 8h.01" />
            </svg>
          </button>
          <span
            role="tooltip"
            className="pointer-events-none invisible absolute top-1/2 left-full z-20 ml-1.5 flex -translate-y-1/2 gap-2.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] whitespace-nowrap text-muted opacity-0 shadow-[0_8px_24px_rgba(31,42,97,0.14)] transition-opacity group-focus-within/legend:visible group-focus-within/legend:opacity-100 group-hover/legend:visible group-hover/legend:opacity-100"
          >
            {[
              ["완료", C.done],
              ["실패", C.failed],
              ["다음", C.driving],
              ["남음", C.pending],
            ].map(([label, color]) => (
              <span key={label} className="flex items-center gap-1">
                <span className="size-1.5 rounded-full" style={{ background: color }} />
                {label}
              </span>
            ))}
          </span>
        </span>
        <Link href={href} className="ml-auto font-semibold whitespace-nowrap text-brand-navy hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky">
          배송지별 시간 보기 ›
        </Link>
      </div>

      {/* 선: 위 = 지금 시각 글자, 가운데 가는 선(2px), 아래 = 시각 눈금(처음 · 끝 눈금은 안쪽으로 붙인다). 2026-12-09 더 깔끔하게 */}
      <div className="relative mx-1 mt-1 h-[40px]">
        <span className="absolute inset-x-0 top-[19px] h-[2px] rounded-full" style={{ background: C.track }} aria-hidden="true" />
        <span
          className="absolute left-0 top-[19px] h-[2px] rounded-full bg-[#cdd5e6]"
          style={{ width: now === null ? "0%" : `${pct(now)}%`, transition: "width 1.2s cubic-bezier(0.2,0.7,0.2,1)" }}
          aria-hidden="true"
        />
        {ticks.map((m, i) => (
          <span
            key={m}
            className={`absolute top-[28px] text-[10px] whitespace-nowrap text-[#a3adbf] ${i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
            style={{ left: `${pct(m)}%` }}
            aria-hidden="true"
          >
            {String(Math.floor(m / 60)).padStart(2, "0")}시
          </span>
        ))}
        {/* 지금: 얇은 남색 세로선 + 위에 작은 시각 */}
        {nowIn && (
          <span className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${pct(now!)}%` }} title={`지금 ${toHHMM(now!)}`}>
            <span className="text-[9.5px] leading-[11px] font-bold whitespace-nowrap text-brand-navy">{toHHMM(now!)}</span>
            <span className="mt-px h-[12px] w-px bg-brand-navy/70" aria-hidden="true" />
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
              aria-label={`${s.time} ${s.place} ${isNext ? "다음 배송" : st.label}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="absolute top-[20px] grid size-4 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
              style={{ left: `${pct(toMin(s.time))}%` }}
            >
              <span
                className={`rounded-full transition-transform duration-150 ${hover === i ? "scale-150" : ""} ${isNext ? "size-[8px] shadow-[0_0_0_3px_rgba(124,194,66,0.25)]" : "size-[7px]"}`}
                style={{ background: isNext ? C.driving : st.color }}
              />
              {hover === i && (
                <span className={`pointer-events-none absolute bottom-[18px] left-1/2 z-20 min-w-[132px] rounded-lg border border-line bg-white px-2.5 py-1.5 text-left shadow-[0_8px_24px_rgba(31,42,97,0.14)] ${styles.pop}`}>
                  <span className="block text-[11px] font-bold text-faint tabular-nums">
                    {s.time}
                    {isNext ? " · 다음 배송" : ""}
                  </span>
                  <span className="block truncate text-[12.5px] font-bold text-ink">{s.place}</span>
                  <span className={`mt-1 inline-block rounded px-1.5 text-[10.5px] leading-[17px] font-bold ${isNext ? TAG.driving : st.tag}`}>{isNext ? "배송중" : st.label}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
