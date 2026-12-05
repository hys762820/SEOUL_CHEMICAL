// 홈 맨 위 날씨 영역(뼈대). 옅은 하늘색 바탕에 산·눈 그림, 왼쪽 위 날짜, 가운데 큰 시각, 아래 시간대 줄, 오른쪽 위 예상 적설량.
// 기상알림이 홈 값(app/(app)/weather/_lib/public.ts)을 내놓으면 forecast 로 받아 채운다. 그 전에는 "준비 중" 빈 틀로 보인다.

import Link from "next/link";

/** 기상알림에서 받을 값의 모양(가안). 함수가 들어오면 그 모양에 맞춰 고친다. */
export type HeroForecast = {
  /** 지역 이름(예: 경기 서부) */
  region: string;
  /** 강설 시작 예상 시각 "18:00" */
  startAt: string;
  /** 예상 적설량 "3~5" (cm) */
  amountCm: string;
  /** 시간대 줄: 시각과 그 시각의 상태(예: 강설 가능·강설 임박·강설 시작…). now = 지금, main = 강설 시작 */
  timeline: { time: string; label: string; now?: boolean; main?: boolean }[];
};

/** 빈 틀일 때 시간대 줄에 보일 자리(시각만, 상태는 "—") */
const EMPTY_TIMES = ["09:00", "12:00", "15:00", "18:00", "21:00", "00:00", "03:00"];

export function WeatherHero({ today, forecast }: { today: string; forecast: HeroForecast | null }) {
  const timeline = forecast?.timeline ?? EMPTY_TIMES.map((time) => ({ time, label: "—", now: false, main: false }));
  return (
    <section className="relative isolate mb-4 overflow-hidden rounded-3xl border border-white/70 bg-[linear-gradient(160deg,#eef4fb_0%,#e4edf8_45%,#f3f7fc_100%)] px-8 pt-6 pb-7 shadow-[0_10px_40px_rgba(31,42,97,0.07)] max-[720px]:px-5 max-[720px]:pt-5">
      <HeroArt />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2.5 text-[14px] font-semibold text-[#3d4a72]">
            {today}
            <span className="h-3 w-px bg-[#b9c4d8]" aria-hidden="true" />
            <span className="inline-flex items-center gap-1">
              <PinIcon />
              {forecast?.region ?? "지역 준비 중"}
            </span>
          </p>
          <div className="mt-2 flex flex-wrap items-end gap-x-5 gap-y-1">
            <p
              className={`text-[72px] leading-none font-light tracking-[-0.04em] tabular-nums max-[480px]:text-[52px] ${forecast ? "text-brand-navy" : "text-[#a9b8d0]"}`}
            >
              {forecast?.startAt ?? "--:--"}
            </p>
            <p className="mb-2 flex items-center gap-3 text-[17px] font-semibold text-[#3d4a72]">
              <span className="h-5 w-px bg-[#b9c4d8]" aria-hidden="true" />
              {forecast ? "강설 시작 예상" : "강설 예보 준비 중"}
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#3d4a72]">
            <CloudIcon />
            예상 적설량
          </p>
          <p className="mt-0.5 text-[30px] leading-tight font-light text-brand-navy tabular-nums">
            {forecast?.amountCm ?? "—"}
            <span className="ml-1 text-[16px]">cm</span>
          </p>
          {!forecast && (
            <Link href="/weather" className="mt-1 inline-block text-[12px] font-semibold text-[#5f6f96] hover:text-brand-navy hover:underline">
              기상알림 열기 →
            </Link>
          )}
        </div>
      </div>

      {/* 시간대 줄: 점과 선, 아래에 시각과 상태 */}
      <ol className="relative mt-7 grid" style={{ gridTemplateColumns: `repeat(${timeline.length}, minmax(0, 1fr))` }} aria-label="시간대별 강설 예보">
        {/* 첫 점 가운데에서 마지막 점 가운데까지 잇는 선 */}
        <span className="absolute top-[7px] h-px bg-white/90" style={{ left: `${50 / timeline.length}%`, right: `${50 / timeline.length}%` }} aria-hidden="true" />
        {timeline.map((t) => (
          <li key={t.time} className="relative flex flex-col items-center text-center">
            <span
              className={`relative z-10 rounded-full ${
                t.main ? "size-[15px] border-[3px] border-brand-sky bg-white shadow-[0_0_0_4px_rgba(28,150,204,0.18)]" : "mt-[3px] size-[9px] bg-white shadow-[0_0_0_2px_rgba(255,255,255,0.6)]"
              }`}
            />
            <span className={`mt-2 text-[12.5px] tabular-nums ${t.main ? "font-bold text-brand-navy" : "text-[#4c5a80]"}`}>{t.time}</span>
            <span className={`text-[11.5px] ${t.main ? "font-semibold text-brand-navy" : "text-[#6d7a9c]"} max-[480px]:hidden`}>{t.now ? "현재" : t.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 바탕 그림: 옅은 빛, 겹친 산, 흩날리는 눈(장식) */
function HeroArt() {
  return (
    <svg className="pointer-events-none absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="home-hero-glow" cx="62%" cy="30%" r="45%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="home-hero-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c9d9ee" stopOpacity="0.75" />
          <stop offset="100%" stopColor="#e6eef8" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="home-hero-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b7cbe6" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#eaf1f9" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="300" fill="url(#home-hero-glow)" />
      <path d="M380 210 C 470 150 520 120 600 140 C 660 155 700 110 760 100 C 830 90 880 150 960 160 C 1040 170 1100 140 1200 150 L1200 300 L380 300 Z" fill="url(#home-hero-far)" />
      <path d="M300 250 C 420 200 500 190 580 205 C 650 218 720 170 800 175 C 880 180 950 230 1040 225 C 1110 221 1160 205 1200 210 L1200 300 L300 300 Z" fill="url(#home-hero-near)" />
      <g fill="#ffffff" opacity="0.85">
        {[
          [820, 40, 1.6],
          [905, 70, 1.2],
          [980, 30, 1.8],
          [1050, 85, 1.3],
          [760, 95, 1.1],
          [1120, 50, 1.5],
          [690, 55, 1.2],
          [940, 120, 1],
        ].map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

function CloudIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 16a4 4 0 1 1 .9-7.9A5.5 5.5 0 0 1 18.5 10 3 3 0 0 1 18 16z" />
      <path d="M8 19.5h.01M12 20.5h.01M16 19.5h.01" />
    </svg>
  );
}
