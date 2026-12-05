"use client";

// 맨 위 띠의 시계(서울 시각, 1초마다 확인, 쌍점 깜빡임). 처음 그림은 서버가 준 값으로 그려 화면이 어긋나지 않게 한다.

import { useEffect, useState } from "react";

function seoulNow(): { h: number; m: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return { h: Number(p.hour), m: Number(p.minute) };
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
      <span className="home-blink mx-0.5 inline-block -translate-y-[0.08em] text-brand-sky">:</span>
      {pad(t.m)}
    </time>
  );
}
