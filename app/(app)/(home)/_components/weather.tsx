// 홈 맨 위 날씨 영역. 테두리 없이 본문 너비를 꽉 채우고, 시안의 안개·산 배경(_assets/hero-bg.png, 시안에서 글자를 지운 것)을 그대로 쓴다.
// 아래 끝은 바탕색으로 서서히 이어지고, 카드가 그 위로 살짝 올라온다(card.tsx Grid 의 -mt).
// 기상알림이 홈 값(app/(app)/weather/_lib/public.ts)을 내놓으면 forecast 로 받아 채운다. 그 전에는 빈 틀(—)로 보인다.

import Link from "next/link";
import heroBg from "../_assets/hero-bg.png";

/** 기상알림에서 받을 값의 모양(가안). 함수가 들어오면 그 모양에 맞춰 고친다. */
export type HeroForecast = {
  region: string;
  /** 강설 시작 예상 "18:00" */
  startAt: string;
  /** 예상 적설량 "3~5" (cm) */
  amountCm: string;
  /** 시간대: now = 지금, main = 강설 시작 */
  timeline: { time: string; label: string; now?: boolean; main?: boolean }[];
};

const EMPTY_TIMES = ["09:00", "12:00", "15:00", "18:00", "21:00", "00:00", "03:00"];

export function Weather({ today, forecast, top }: { today: string; forecast: HeroForecast | null; top?: React.ReactNode }) {
  const timeline = forecast?.timeline ?? EMPTY_TIMES.map((time) => ({ time, label: "", now: false, main: false }));
  return (
    // 본문 여백(px-8, pt-6)만큼 밖으로 넓힌다. 넓은 화면에서는 배경 층(아래 absolute)이 화면 왼쪽 끝~오른쪽 끝을 채운다.
    // 좁은 화면(720px 이하)은 이 section 바탕으로 배경을 그린다.
    <section
      className="-mx-8 -mt-6 bg-cover bg-[center_35%] max-[720px]:-mx-4 max-[720px]:-mt-3.5 min-[721px]:h-[280px] min-[721px]:bg-none"
      style={{ backgroundImage: `url(${heroBg.src})` }}
    >
      {/*
        배경 층: 위치 기준이 되는 조상이 없어 left/right 0 이 화면(스크롤바 제외) 양끝이 된다. top 은 지정하지 않아 이 section 맨 위에 놓인다.
        z-index 를 주지 않아 위쪽 메뉴(sticky, z-10) 밑으로 지나간다.
      */}
      <div
        className="pointer-events-none absolute inset-x-0 h-[280px] bg-cover bg-[center_35%] max-[720px]:hidden"
        style={{ backgroundImage: `url(${heroBg.src})` }}
        aria-hidden="true"
      >
        {/* 아래 끝을 바탕색(canvas)으로 이어 붙인다 */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-[linear-gradient(to_bottom,transparent,#f6f8fb)]" />
      </div>

      <div className="relative z-[1] mx-auto max-w-[1480px] px-10 pt-4 pb-14 max-[720px]:px-5 max-[720px]:pb-10">
      {/* 맨 위 줄: 관세환율(홈 최상단) */}
      {top}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2.5 text-[13.5px] font-semibold text-[#2f3d66]">
            {today}
            <span className="h-3 w-px bg-[#9fb0cc]" aria-hidden="true" />
            <span className="inline-flex items-center gap-1">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
              {forecast?.region ?? "지역 —"}
            </span>
          </p>
          <p className="mt-1 flex flex-wrap items-end gap-x-4">
            <span
              className={`font-serif text-[56px] leading-none font-light tracking-[-0.02em] tabular-nums max-[480px]:text-[44px] ${forecast ? "text-brand-navy" : "text-[#8ea2c4]"}`}
            >
              {forecast?.startAt ?? "--:--"}
            </span>
            <span className="mb-1.5 flex items-center gap-3 text-[15px] font-semibold text-[#2f3d66]">
              <span className="h-4 w-px bg-[#9fb0cc]" aria-hidden="true" />
              {forecast ? "강설 시작 예상" : "강설 예보 준비 중"}
            </span>
          </p>
        </div>

        <div className="text-right">
          <p className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2f3d66]">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 16a4 4 0 1 1 .9-7.9A5.5 5.5 0 0 1 18.5 10 3 3 0 0 1 18 16z" />
              <path d="M8 19.5h.01M12 20.5h.01M16 19.5h.01" />
            </svg>
            예상 적설량
          </p>
          <p className={`text-[28px] leading-tight font-light tabular-nums ${forecast ? "text-brand-navy" : "text-[#8ea2c4]"}`}>
            {forecast?.amountCm ?? "—"}
            <span className="ml-1 text-[15px]">cm</span>
          </p>
          {!forecast && (
            <Link href="/weather" className="text-[12px] font-semibold text-[#3d4f7a] hover:text-brand-navy hover:underline">
              기상알림 열기 →
            </Link>
          )}
        </div>
      </div>

      {/* 시간대 줄 */}
      <ol className="relative mt-4 grid max-[560px]:hidden" style={{ gridTemplateColumns: `repeat(${timeline.length}, minmax(0, 1fr))` }} aria-label="시간대별 강설 예보">
        <span className="absolute top-[6px] h-px bg-white" style={{ left: `${50 / timeline.length}%`, right: `${50 / timeline.length}%` }} aria-hidden="true" />
        {timeline.map((t) => (
          <li key={t.time} className="relative flex flex-col items-center text-center">
            <span
              className={`relative z-10 rounded-full ${t.main ? "size-[14px] border-[3px] border-brand-sky bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.45)]" : "mt-[2px] size-[9px] bg-white"}`}
            />
            <span className={`mt-1.5 text-[12px] tabular-nums ${t.main ? "font-bold text-brand-navy" : "text-[#2f3d66]"}`}>{t.time}</span>
            {t.label && <span className="text-[11px] text-[#4c5a80]">{t.now ? "현재" : t.label}</span>}
          </li>
        ))}
      </ol>
      </div>
    </section>
  );
}
