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
 * 둘레로 눈송이 3개가 천천히 계속 내린다(눈사람은 흔들리지 않음, 움직임 줄이기 설정이면 눈송이도 멈춤).
 */
function Snowman() {
  // 눈송이 3개가 둘레로 천천히 계속 내린다(2026-12-08 담당자 요청: 흔들림 대신)
  const flakes = [
    { left: "1px", delay: "0s", size: 4 },
    { left: "33px", delay: "1.2s", size: 3.5 },
    { left: "17px", delay: "2.4s", size: 3 },
  ];
  return (
    <span title="눈 예보가 있어요" className="relative -ml-3 inline-flex h-[36px] w-[40px] items-end justify-center">
      {/* 둘레에 내리는 눈송이 3개 */}
      {flakes.map((f, i) => (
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
