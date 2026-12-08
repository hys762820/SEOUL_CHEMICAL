// 눈 예보 표시: 강설 예보에 해당 지역(눈 강수확률 70% 이상 또는 대설특보)이 있을 때만
//   - 제목 '오늘의 브리핑' 옆에 작은 눈사람(둘레로 눈이 잠깐 내리다 멈춤, 살짝 흔들림)과 알림 '눈 예보 · 강원 90% 외 N곳'(누르면 강설 예보 화면).
//   - 화면 위로 눈이 내리던 효과(snow-fall.tsx)는 2026-12-08 담당자 요청으로 뺐다.
// 값은 기상의 public.ts(getWeatherHomeSummary)만 부른다. 샘플(기상청 인증키 없음)·실패면 아무것도 그리지 않는다(진짜 예보로 오해하지 않게).
// 예시 화면(?preview=1)에서는 모습을 볼 수 있게 가명 지역으로 늘 보여 준다.

import Link from "next/link";
import { getWeatherHomeSummary } from "../../weather/_lib/public";

export async function Snow({ preview = false }: { preview?: boolean }) {
  const w = preview ? null : await getWeatherHomeSummary();
  const regions = preview ? [{ name: "예시 지역", maxP: 80, warn: null }] : w && !w.failed && !w.isSample ? w.regions : [];
  if (regions.length === 0) return null;
  const top = regions[0];
  const label = `${top.name} ${top.warn ?? `${top.maxP}%`}${regions.length > 1 ? ` 외 ${regions.length - 1}곳` : ""}`;
  return (
    <>
      <Snowman />
      <Link
        href="/weather"
        title={`강설 예보 화면으로${w?.issuedLabel ? ` (발표 ${w.issuedLabel})` : ""}`}
        className="relative z-10 flex items-center gap-1.5 rounded-full bg-white px-2.5 text-[11.5px] leading-[22px] font-bold text-brand-navy shadow-[0_1px_2px_rgba(31,42,97,0.08)] ring-1 ring-[#d6deea] transition-colors hover:bg-[#f4f7fb] max-[720px]:hidden"
      >
        <span className="text-brand-sky" aria-hidden="true">
          ❄
        </span>
        눈 예보 · {label}
        {preview && <span className="font-medium text-faint">(예시)</span>}
      </Link>
    </>
  );
}

/**
 * 작은 눈사람(눈 예보가 있을 때만 제목 옆, 2026-12-08 담당자 요청). 아래 몸통이 머리보다 큰 정석 모양.
 * 처음 몇 초 동안 둘레로 눈이 조금 내리다가 사라지고, 눈사람은 천천히 살짝 흔들린다(움직임 줄이기 설정이면 둘 다 멈춤).
 */
function Snowman() {
  const flakes = [
    { left: "2px", delay: "0s", size: 3 },
    { left: "30px", delay: "0.6s", size: 2.5 },
    { left: "14px", delay: "1.1s", size: 2 },
    { left: "36px", delay: "1.7s", size: 3 },
    { left: "8px", delay: "2.2s", size: 2.5 },
    { left: "24px", delay: "2.8s", size: 2 },
  ];
  return (
    <span title="눈 예보가 있어요" className="relative -ml-3 inline-flex h-[40px] w-[40px] items-end justify-center">
      {/* 둘레에 내리는 눈(세 번 내리고 멈춤) */}
      {flakes.map((f, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="home-snowman-flake absolute top-0 rounded-full bg-[#9fd3ef]"
          style={{ left: f.left, width: f.size, height: f.size, animationDelay: f.delay }}
        />
      ))}
      <svg width="28" height="36" viewBox="0 0 28 36" role="img" aria-label="눈사람(눈 예보)" className="home-snowman relative">
        {/* 몸통(크게) · 머리(작게) */}
        <circle cx="14" cy="26.5" r="8.8" fill="#fff" stroke="#c9d6e8" strokeWidth="1.2" />
        <circle cx="14" cy="13" r="5.6" fill="#fff" stroke="#c9d6e8" strokeWidth="1.2" />
        {/* 나뭇가지 팔 */}
        <path d="M6.2 23.5 2 20.5M3.4 21.4l-1.6-.3M21.8 23.5l4.2-3M24.6 21.4l1.6-.3" stroke="#8a5a2b" strokeWidth="1.1" strokeLinecap="round" />
        {/* 모자 */}
        <rect x="9.6" y="2" width="8.8" height="5.4" rx="1" fill="#1f2a61" />
        <rect x="7.4" y="7" width="13.2" height="1.9" rx="0.9" fill="#1f2a61" />
        <rect x="9.6" y="5.6" width="8.8" height="1.2" fill="#e0453b" />
        {/* 눈 · 코 · 입 */}
        <circle cx="12" cy="12.2" r="0.85" fill="#1b2140" />
        <circle cx="16" cy="12.2" r="0.85" fill="#1b2140" />
        <path d="M14 13.4l3.4 1-3.4.6z" fill="#f08a24" />
        <path d="M11.8 15.6q2.2 1.2 4.4 0" stroke="#1b2140" strokeWidth="0.7" fill="none" strokeLinecap="round" />
        {/* 목도리 */}
        <path d="M8.8 18.6h10.4" stroke="#e0453b" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M17.6 19.2v3.4" stroke="#e0453b" strokeWidth="1.8" strokeLinecap="round" />
        {/* 단추 */}
        <circle cx="14" cy="23.6" r="0.95" fill="#1c96cc" />
        <circle cx="14" cy="27" r="0.95" fill="#1c96cc" />
        <circle cx="14" cy="30.4" r="0.95" fill="#1c96cc" />
      </svg>
    </span>
  );
}
