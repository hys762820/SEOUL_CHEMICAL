"use client";

// 홈의 움직이는 조각(브라우저에서만 움직인다). 값은 서버 카드가 넘겨준 것만 쓴다(데이터를 직접 읽지 않는다).
//   CountUp: 숫자가 0에서 올라감 · AnimatedRing: 진행 원이 차오름 · InteractiveDonut: 품목 원형 차트(그려짐 + 마우스 올리면 그 품목 강조)
// '동작 줄이기'를 켜면 바로 최종 값으로 보인다.

import { useEffect, useId, useState } from "react";

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 처음 그린 뒤 한 박자 늦게 true(전환 효과의 시작점) */
function useMounted(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return on;
}

/** 숫자가 0에서 value 까지 올라감 */
export function CountUp({ value, decimals = 0, duration = 800 }: { value: number; decimals?: number; duration?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reducedMotion()) {
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min((t - t0) / duration, 1);
      setShown(value * (1 - Math.pow(1 - p, 3))); // 끝으로 갈수록 느려짐
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{shown.toLocaleString("ko-KR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

/** 진행 원(0~1)이 차오름. 선은 하늘색→남색 그라데이션. 가운데 글자는 children */
export function AnimatedRing({ ratio, size = 72, stroke = 8, children }: { ratio: number; size?: number; stroke?: number; children: React.ReactNode }) {
  const on = useMounted();
  const id = `ring${useId().replace(/[^a-zA-Z0-9]/g, "")}`; // url(#…) 에 쓸 수 있는 글자만
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const len = (on ? Math.min(Math.max(ratio, 0), 1) : 0) * c;
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38b6ee" />
            <stop offset="100%" stopColor="#1f2a61" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef1f6" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${len} ${c}`}
          style={{ transition: "stroke-dasharray 1s cubic-bezier(0.2, 0.7, 0.2, 1)" }}
        />
      </svg>
      <span className="absolute inset-0 grid place-content-center text-[15px] font-bold text-ink tabular-nums">
        <span className="whitespace-nowrap">{children}</span>
      </span>
    </div>
  );
}

export type DonutSlice = { label: string; value: number; color: string };

/**
 * 품목 원형 차트 + 범례. 처음에 조각이 그려지고, 조각이나 범례 줄에 마우스를 올리면(키보드로 가도) 그 품목만 진하게 보이고
 * 가운데에 품목 이름·건수가 뜬다.
 */
export function InteractiveDonut({
  slices,
  centerSub,
  caption,
  aside,
  size = 108,
  stroke = 11,
  legendCols = 1,
}: {
  slices: DonutSlice[];
  centerSub: string;
  /** 범례 위 작은 제목 */
  caption?: string;
  /** 범례 위에 놓을 조각(예: 오늘·어제 건수) */
  aside?: React.ReactNode;
  size?: number;
  stroke?: number;
  /** 범례 열 수(품목이 많을 때 2열로 높이를 줄인다) */
  legendCols?: 1 | 2;
}) {
  const on = useMounted();
  const [hover, setHover] = useState<number | null>(null);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((n, s) => n + s.value, 0);
  const gap = slices.filter((s) => s.value > 0).length > 1 ? 2 : 0;
  const arcs = slices.map((s, i) => {
    const len = total > 0 ? (s.value / total) * c : 0;
    const start = slices.slice(0, i).reduce((n, p) => n + (total > 0 ? (p.value / total) * c : 0), 0);
    return { s, i, dash: Math.max(len - gap, 0.01), start };
  });
  const active = hover !== null ? slices[hover] : null;
  return (
    <div className="flex items-center gap-5">
      <div className="relative flex-none" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${centerSub} ${total}건`} className="-rotate-90 overflow-visible">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef1f6" strokeWidth={stroke} />
          {total > 0 &&
            arcs
              .filter((a) => a.s.value > 0)
              .map(({ s, i, dash, start }) => (
                <circle
                  key={s.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hover === i ? stroke + 4 : stroke}
                  strokeDasharray={`${on ? dash : 0} ${c}`}
                  strokeDashoffset={-start}
                  opacity={hover === null || hover === i ? 1 : 0.3}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  className="cursor-pointer"
                  style={{ transition: "stroke-dasharray 0.9s cubic-bezier(0.2,0.7,0.2,1), opacity 0.15s, stroke-width 0.15s" }}
                >
                  <title>{`${s.label} ${s.value}건`}</title>
                </circle>
              ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-3 text-center">
          <span className="text-[24px] leading-none font-extrabold text-ink tabular-nums">{active ? active.value : <CountUp value={total} />}</span>
          <span className="mt-1 max-w-[76px] truncate text-[11px] font-semibold text-faint">{active ? active.label : centerSub}</span>
        </div>
      </div>
      <div className="min-w-0 flex-1">
      {aside}
      {caption && slices.length > 0 && <p className="mt-3 mb-1 px-1.5 text-[11.5px] font-medium text-faint">{caption}</p>}
      <ul className={`grid gap-0.5 ${legendCols === 2 && slices.length > 2 ? "grid-cols-2 gap-x-3" : ""}`}>
        {slices.map((s, i) => (
          <li key={s.label}>
            <button
              type="button"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className={`flex w-full items-center gap-2 rounded-md px-1.5 py-0.5 text-left text-[12px] transition-colors ${hover === i ? "bg-[#f1f5fb]" : ""}`}
            >
              <span className="size-2.5 flex-none rounded-[3px]" style={{ background: s.color }} aria-hidden="true" />
              <span className={`min-w-0 truncate ${hover === i ? "font-bold text-ink" : "text-muted"}`}>{s.label}</span>
              <span className="ml-auto font-bold text-ink tabular-nums">{s.value}건</span>
            </button>
          </li>
        ))}
      </ul>
      </div>
    </div>
  );
}
