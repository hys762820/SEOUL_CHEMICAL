"use client";

// 홈의 움직이는 조각(브라우저에서만 움직인다). 값은 서버 카드가 넘겨준 것만 쓴다(데이터를 직접 읽지 않는다).
//   CountUp: 숫자가 0에서 올라감 · AnimatedRing: 진행 원이 차오름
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
export function AnimatedRing({ ratio, size = 72, stroke = 8, labelClassName = "text-[15px]", children }: { ratio: number; size?: number; stroke?: number; labelClassName?: string; children: React.ReactNode }) {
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
      <span className={`absolute inset-0 grid place-content-center font-bold text-ink tabular-nums ${labelClassName}`}>
        <span className="whitespace-nowrap">{children}</span>
      </span>
    </div>
  );
}
