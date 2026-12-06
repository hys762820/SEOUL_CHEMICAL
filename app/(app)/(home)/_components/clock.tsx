"use client";

// 맨 위 띠 왼쪽의 시계 카드(서울 시각). 2026-12-06 담당자가 준 참고 그림처럼 다시 디자인:
//   반투명 흰 카드 안에 왼쪽 바늘 시계(눈금 12개 · 시침 · 분침 · 하늘색 초침), 오른쪽 큰 숫자 시각과 날짜.
// 처음 그림은 서버가 준 시·분으로 그리고(화면이 어긋나지 않게), 초침은 브라우저에서 시각을 읽은 뒤부터 보인다. 1초마다 갱신.

import { useEffect, useState } from "react";

type Time = { h: number; m: number; s: number | null };

function seoulNow(): Time {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return { h: Number(p.hour), m: Number(p.minute), s: Number(p.second) };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 중심(50,50)에서 각도(시계 방향, 12시 = 0도)로 r 만큼 간 점 */
function point(deg: number, r: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  // 소수 둘째 자리까지(서버·브라우저의 아주 작은 계산 차이로 그림이 어긋났다는 경고가 나지 않게)
  const round = (v: number) => Math.round(v * 100) / 100;
  return { x: round(50 + r * Math.cos(rad)), y: round(50 + r * Math.sin(rad)) };
}

function Hand({ deg, length, tail = 0, width, color }: { deg: number; length: number; tail?: number; width: number; color: string }) {
  const a = point(deg + 180, tail);
  const b = point(deg, length);
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={width} strokeLinecap="round" />;
}

function Face({ t, size }: { t: Time; size: number }) {
  const minuteDeg = t.m * 6 + (t.s ?? 0) * 0.1;
  const hourDeg = (t.h % 12) * 30 + t.m * 0.5;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="flex-none">
      {/* 눈금 12개: 3·6·9·12시는 조금 길고 진하게 */}
      {Array.from({ length: 12 }, (_, i) => {
        const major = i % 3 === 0;
        const a = point(i * 30, major ? 37 : 40);
        const b = point(i * 30, 45);
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={major ? "#1f2a61" : "#a3acc0"} strokeWidth={major ? 2.4 : 1.6} strokeLinecap="round" />;
      })}
      <Hand deg={hourDeg} length={23} tail={4} width={3.6} color="#1f2a61" />
      <Hand deg={minuteDeg} length={34} tail={5} width={2.4} color="#1f2a61" />
      {t.s !== null && <Hand deg={t.s * 6} length={39} tail={9} width={1.1} color="#1c96cc" />}
      <circle cx="50" cy="50" r="3.6" fill="#1f2a61" />
      <circle cx="50" cy="50" r="1.3" fill="#ffffff" />
    </svg>
  );
}

export function ClockCard({ initial, dateLabel }: { initial: { h: number; m: number }; dateLabel: string }) {
  const [t, setT] = useState<Time>({ ...initial, s: null });
  useEffect(() => {
    const first = requestAnimationFrame(() => setT(seoulNow()));
    const id = setInterval(() => setT(seoulNow()), 1_000);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(id);
    };
  }, []);
  return (
    <div
      role="group"
      aria-label={`지금 서울 ${pad(t.h)}시 ${pad(t.m)}분, ${dateLabel}`}
      className="flex flex-none items-center gap-4 rounded-[18px] bg-white/75 py-2.5 pr-6 pl-3 shadow-[0_1px_2px_rgba(31,42,97,0.06),0_10px_28px_-14px_rgba(31,42,97,0.32)] ring-1 ring-white backdrop-blur-sm"
    >
      <Face t={t} size={76} />
      <div>
        <p className="text-[30px] leading-none font-bold tracking-[-0.03em] text-brand-navy tabular-nums" aria-hidden="true">
          {pad(t.h)}:{pad(t.m)}
        </p>
        <p className="mt-2 text-[12px] font-medium whitespace-nowrap text-muted">
          {dateLabel}
          <span className="ml-1.5 text-faint">서울</span>
        </p>
      </div>
    </div>
  );
}
