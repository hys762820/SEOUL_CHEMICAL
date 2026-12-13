// 눈사람 · 눈 예보 알림(2026-12-09 담당자 요청): 평소에는 보이지 않고, '예시 화면'을 켰을 때만
//   날짜 · 시각 옆에 은은하게 나타나(약 1.2초, 살짝 떠오름) 그 자리에 머문다. 눈사람 둘레로 눈송이 3개가 계속 내린다.
//   (2026-12-08까지는 강설 예보에 해당 지역이 있으면 실제 값으로도 보였다. 기상 public.ts 의 getWeatherHomeSummary)
// 알림을 누르면 강설 예보 화면.
// 예시 화면을 끄면 바로 없애지 않고 약 1.2초 동안 은은하게 사라진 뒤 빠진다(2026-12-10 담당자 요청: 너무 확 사라짐).

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** 사라지는 데 걸리는 시간(home-motion.css 의 home-snow-out 과 같게) */
const OUT_MS = 1200;

export function Snow({ preview = false }: { preview?: boolean }) {
  const [phase, setPhase] = useState<"in" | "out" | "gone">(preview ? "in" : "gone");
  const [seen, setSeen] = useState(preview);
  if (seen !== preview) {
    setSeen(preview);
    setPhase(preview ? "in" : "out");
  }
  useEffect(() => {
    if (phase !== "out") return;
    const timer = setTimeout(() => setPhase("gone"), OUT_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === "gone") return null;
  return (
    <span aria-hidden={phase === "out" || undefined} className={`${phase === "in" ? "home-snow-in" : "home-snow-out pointer-events-none"} flex items-center gap-x-2`}>
      <Snowman />
      {/* 눈 예보 알림(2026-12-09 다시 디자인: 타원 바탕 없이 글자만): 눈송이 · '눈 예보'(하늘) · 지역 확률(검정). 마우스를 올리면 밑줄 */}
      <Link
        href="/weather"
        title="강설 예보 화면으로(예시)"
        className="group inline-flex items-center gap-1.5 text-body whitespace-nowrap max-[720px]:hidden"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1c96cc" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m10 20-1.25-2.5L6 18M10 4 8.75 6.5 6 6M14 20l1.25-2.5L18 18M14 4l1.25 2.5L18 6" />
          <path d="m17 21-3-6h-4M17 3l-3 6 1.5 3M2 12h6.5L10 9M20 10l-1.5 2 1.5 2" />
          <path d="M22 12h-6.5L14 15M4 10l1.5 2L4 14M7 21l3-6-1.5-3M7 3l3 6h4" />
        </svg>
        <b className="font-bold text-brand-sky">눈 예보</b>
        <span className="font-semibold text-ink tabular-nums underline-offset-2 group-hover:underline">예시 지역 80%</span>
      </Link>
    </span>
  );
}

/**
 * 작은 눈사람(2026-12-08 담당자 요청). 아래 몸통이 머리보다 큰 정석 모양.
 * 예시 화면에서만 나온다. 둘레로 눈송이 3개가 천천히 계속 내린다(2026-12-09 다시 넣음, 움직임 줄이기 설정이면 멈춤).
 */
function Snowman() {
  return (
    <span title="눈 예보가 있어요" className="relative -ml-3 inline-flex h-[36px] w-[40px] items-end justify-center">
      {/* 둘레에 내리는 눈송이 3개(2026-12-09 담당자 요청으로 다시) */}
      {[
        { left: "3px", delay: "0s", size: 4 },
        { left: "33px", delay: "1.2s", size: 3.5 },
        { left: "18px", delay: "2.4s", size: 3 },
      ].map((f, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="home-snowman-flake absolute top-0 rounded-full bg-[#8ccbeb] shadow-[0_0_2px_rgba(28,150,204,0.5)]"
          style={{ left: f.left, width: f.size, height: f.size, animationDelay: f.delay }}
        />
      ))}
      {/* 통통하고 키 작은 눈사람(2026-12-08 담당자 요청: 너무 길어 더 귀엽게): 털모자 · 볼터치 · 웃는 입 · 목도리. 몸통이 머리보다 크다 */}
      <svg width="30" height="30" viewBox="0 0 30 30" role="img" aria-label="눈사람(눈 예보)" className="relative">
        {/* 몸통 · 머리 */}
        {/* 테두리는 옅게(2026-12-10 담당자 요청: #c9d6e8 · 1.1 → #dbe3ee · 1) */}
        <ellipse cx="15" cy="22.2" rx="9.6" ry="7.3" fill="#fff" stroke="#dbe3ee" strokeWidth="1" />
        <circle cx="15" cy="11.6" r="7" fill="#fff" stroke="#dbe3ee" strokeWidth="1" />
        {/* 털모자(방울) */}
        <path d="M8.4 9.6a6.6 6.6 0 0 1 13.2 0z" fill="#1f2a61" />
        <rect x="7.8" y="8.6" width="14.4" height="2.3" rx="1.15" fill="#3d5bb5" />
        <circle cx="15" cy="2.9" r="1.7" fill="#e0453b" />
        {/* 눈 · 볼 · 코 · 입 */}
        <circle cx="12.4" cy="13" r="0.95" fill="#1b2140" />
        <circle cx="17.6" cy="13" r="0.95" fill="#1b2140" />
        <ellipse cx="10.6" cy="15.1" rx="1.2" ry="0.8" fill="#f7a8b8" />
        <ellipse cx="19.4" cy="15.1" rx="1.2" ry="0.8" fill="#f7a8b8" />
        <path d="M15 14.1l2.6.7-2.6.6z" fill="#f08a24" />
        <path d="M13.6 16.3q1.4.9 2.8 0" stroke="#1b2140" strokeWidth="0.7" fill="none" strokeLinecap="round" />
        {/* 목도리 */}
        <path d="M9.4 18.3q5.6 2 11.2 0" stroke="#e0453b" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M18.6 19v3.2" stroke="#e0453b" strokeWidth="1.8" strokeLinecap="round" />
        {/* 단추 */}
        <circle cx="15" cy="22.6" r="0.9" fill="#1c96cc" />
        <circle cx="15" cy="25.6" r="0.9" fill="#1c96cc" />
      </svg>
    </span>
  );
}
