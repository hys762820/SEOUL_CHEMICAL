"use client";

// 맨 위 남색 영역의 인사말과 시계(서울 시각, 1초마다). 처음 그림은 서버가 준 값으로 그려 화면이 어긋나지 않게 한다.

import { useEffect, useState } from "react";

function seoulNow(): { h: number; m: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return { h: Number(p.hour), m: Number(p.minute) };
}

/** 시각에 맞는 인사말 */
export function greetingOf(h: number): string {
  if (h < 5) return "늦은 시간까지 수고 많으세요";
  if (h < 11) return "좋은 아침이에요";
  if (h < 14) return "점심 맛있게 드세요";
  if (h < 18) return "좋은 오후예요";
  return "오늘도 수고 많으셨어요";
}

export function Greeting({ initialHour }: { initialHour: number }) {
  const [h, setH] = useState(initialHour);
  useEffect(() => {
    const id = setInterval(() => setH(seoulNow().h), 60_000);
    return () => clearInterval(id);
  }, []);
  return <>{greetingOf(h)}</>;
}

export function Clock({ initial }: { initial: { h: number; m: number } }) {
  const [t, setT] = useState(initial);
  useEffect(() => {
    const id = setInterval(() => setT(seoulNow()), 1_000);
    return () => clearInterval(id);
  }, []);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <time className="tabular-nums" aria-label={`지금 ${pad(t.h)}시 ${pad(t.m)}분`}>
      {pad(t.h)}
      <span className="home-blink mx-0.5 inline-block -translate-y-[0.06em] text-white/60">:</span>
      {pad(t.m)}
    </time>
  );
}
