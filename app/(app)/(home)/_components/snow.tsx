// 눈사람 · 눈 예보 알림(2026-12-09 담당자 요청): 평소에는 보이지 않고, '예시 화면'을 켰을 때만
//   날짜 · 시각 옆에 은은하게 나타나(약 1.2초, 살짝 떠오름) 그 자리에 머문다. 눈사람 둘레로 눈송이 3개가 계속 내린다.
//   (2026-12-08까지는 강설 예보에 해당 지역이 있으면 실제 값으로도 보였다. 기상 public.ts 의 getWeatherHomeSummary)
// 알림을 누르면 강설 예보 화면.

import Link from "next/link";

export function Snow({ preview = false }: { preview?: boolean }) {
  if (!preview) return null;
  return (
    <span className="home-snow-in flex items-center gap-x-5">
      <Snowman />
      {/* 눈 예보 알림(2026-12-09 다시 디자인): 옅은 하늘 그라데이션 알약 · 흰 원 안 눈송이 · '눈 예보' | 지역 · 확률 · 예시 */}
      <Link
        href="/weather"
        title="강설 예보 화면으로"
        className="inline-flex h-8 items-center gap-2 rounded-full bg-gradient-to-r from-[#e6f3fc] to-[#f2f8fe] pr-3 pl-1 text-[12px] shadow-[0_1px_2px_rgba(28,150,204,0.12)] ring-1 ring-[#cde4f4] transition-[filter] hover:brightness-[0.98] max-[720px]:hidden"
      >
        <span className="grid size-6 place-items-center rounded-full bg-white text-brand-sky shadow-[0_1px_2px_rgba(28,150,204,0.2)]" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M12 2v20M4.2 6.5l15.6 11M19.8 6.5 4.2 17.5M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2" />
          </svg>
        </span>
        <b className="font-bold text-brand-navy">눈 예보</b>
        <span className="h-3 w-px bg-[#bcd8ec]" aria-hidden="true" />
        <span className="font-semibold text-[#2a6f98] tabular-nums">예시 지역 80%</span>
        <span className="rounded-full bg-white/80 px-1.5 text-[10.5px] leading-[16px] font-semibold text-faint">예시</span>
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
        <ellipse cx="15" cy="22.2" rx="9.6" ry="7.3" fill="#fff" stroke="#c9d6e8" strokeWidth="1.1" />
        <circle cx="15" cy="11.6" r="7" fill="#fff" stroke="#c9d6e8" strokeWidth="1.1" />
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
