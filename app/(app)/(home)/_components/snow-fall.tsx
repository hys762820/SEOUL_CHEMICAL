"use client";

// 맨 위 띠에 눈이 내리는 효과(브라우저). 홈을 열 때 한 번, 10초 동안 내리다가 마지막 1.5초에 옅어지며 사라진다(2026-12-06 담당자 요청).
// 눈송이 자리는 브라우저에서 정한다(서버와 그림이 어긋나지 않게). 운영체제의 '동작 줄이기'를 켜면 보이지 않는다.
// 띠와 흰 환율 판 위에 겹쳐 그린다(흰 판 위에서도 보이게 옅은 하늘 테두리 그림자). 마우스는 막지 않는다(pointer-events-none).

import { useEffect, useState } from "react";
import "./home-motion.css";

/** 내리는 시간(ms)과 옅어지는 시간(ms) */
const SHOW_MS = 10_000;
const FADE_MS = 1_500;
/** 눈송이 수 */
const COUNT = 60;

type Flake = { left: number; size: number; duration: number; delay: number; sway: number; opacity: number; glyph: boolean };

function makeFlakes(): Flake[] {
  return Array.from({ length: COUNT }, (_, i) => ({
    left: Math.random() * 100,
    size: 3 + Math.random() * 4,
    duration: 3.2 + Math.random() * 3,
    delay: -Math.random() * 4,
    sway: (Math.random() - 0.5) * 28,
    opacity: 0.65 + Math.random() * 0.35,
    // 여섯 송이에 하나는 ❄ 모양(나머지는 둥근 점)
    glyph: i % 6 === 0,
  }));
}

export function SnowFall() {
  const [flakes, setFlakes] = useState<Flake[] | null>(null);
  const [fading, setFading] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const first = requestAnimationFrame(() => setFlakes(makeFlakes()));
    const fade = setTimeout(() => setFading(true), SHOW_MS - FADE_MS);
    const end = setTimeout(() => setFlakes(null), SHOW_MS);
    return () => {
      cancelAnimationFrame(first);
      clearTimeout(fade);
      clearTimeout(end);
    };
  }, []);
  if (!flakes) return null;
  return (
    <span
      className="pointer-events-none absolute inset-0 z-[2] overflow-hidden rounded-[inherit]"
      style={{ opacity: fading ? 0 : 1, transition: `opacity ${FADE_MS}ms ease` }}
      aria-hidden="true"
    >
      {flakes.map((f, i) =>
        f.glyph ? (
          <span
            key={i}
            className="home-snow absolute top-0 leading-none text-[#8fb4dc]"
            style={{
              left: `${f.left}%`,
              fontSize: f.size * 2.6,
              opacity: f.opacity,
              animationDuration: `${f.duration * 1.2}s`,
              animationDelay: `${f.delay}s`,
              ["--sway" as string]: `${f.sway}px`,
            }}
          >
            ❄
          </span>
        ) : (
          <span
            key={i}
            className="home-snow absolute top-0 rounded-full bg-[radial-gradient(circle,#ffffff_35%,#d5e9f7_100%)] shadow-[0_0_3px_rgba(31,42,97,0.4)]"
            style={{
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              ["--sway" as string]: `${f.sway}px`,
            }}
          />
        ),
      )}
    </span>
  );
}
