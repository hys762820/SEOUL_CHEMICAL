// 홈 맨 위 날씨 줄(낮게): 왼쪽 날짜·강설 시작 예상 시각, 가운데 시간대 줄, 오른쪽 예상 적설량.
// 기상알림이 홈 값(app/(app)/weather/_lib/public.ts)을 내놓으면 forecast 로 받아 채운다. 그 전에는 빈 틀(—)로 보인다.

import Link from "next/link";

/** 기상알림에서 받을 값의 모양(가안). 함수가 들어오면 그 모양에 맞춰 고친다. */
export type HeroForecast = {
  region: string;
  /** 강설 시작 예상 "18:00" */
  startAt: string;
  /** 예상 적설량 "3~5" (cm) */
  amountCm: string;
  /** 시간대: main = 강설 시작 */
  timeline: { time: string; label: string; main?: boolean }[];
};

const EMPTY_TIMES = ["09:00", "12:00", "15:00", "18:00", "21:00", "00:00", "03:00"];

export function Hero({ today, forecast }: { today: string; forecast: HeroForecast | null }) {
  const timeline = forecast?.timeline ?? EMPTY_TIMES.map((time) => ({ time, label: "", main: false }));
  return (
    <section className="relative isolate mb-4 overflow-hidden rounded-2xl border border-line bg-[linear-gradient(100deg,#ffffff_0%,#f2f7fd_45%,#e3eef9_100%)] px-6 py-4 max-[480px]:px-4">
      <Mountains />
      <div className="grid items-center gap-x-8 gap-y-4 min-[900px]:grid-cols-[auto_minmax(0,1fr)_auto]">
        {/* 날짜 · 강설 시작 예상 */}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] font-semibold text-muted">
            {today}
            <span className="text-line">|</span>
            <span>{forecast?.region ?? "지역 —"}</span>
          </p>
          <p className="mt-1 flex items-baseline gap-2.5">
            <span className={`text-[40px] leading-none font-light tracking-[-0.03em] tabular-nums ${forecast ? "text-brand-navy" : "text-[#b3c0d6]"}`}>
              {forecast?.startAt ?? "--:--"}
            </span>
            <span className="text-[14px] font-bold text-[#3d4a72]">{forecast ? "강설 시작 예상" : "강설 예보 준비 중"}</span>
          </p>
        </div>

        {/* 시간대 줄 */}
        <ol className="relative grid min-w-0 max-[640px]:hidden" style={{ gridTemplateColumns: `repeat(${timeline.length}, minmax(0, 1fr))` }} aria-label="시간대별 강설 예보">
          <span className="absolute top-[6px] h-[2px] rounded bg-[#cfdcee]" style={{ left: `${50 / timeline.length}%`, right: `${50 / timeline.length}%` }} aria-hidden="true" />
          {timeline.map((t) => (
            <li key={t.time} className="relative flex flex-col items-center" title={t.label || undefined}>
              <span className={`relative z-10 rounded-full ${t.main ? "size-[14px] border-[3px] border-brand-sky bg-white" : "mt-[2px] size-[10px] border-2 border-[#cfdcee] bg-white"}`} />
              <span className={`mt-1.5 text-[11.5px] tabular-nums ${t.main ? "font-bold text-brand-navy" : "text-faint"}`}>{t.time}</span>
            </li>
          ))}
        </ol>

        {/* 예상 적설량 */}
        <div className="flex items-center gap-3 min-[900px]:justify-end">
          <span className="grid size-10 place-items-center rounded-xl bg-white/80 text-brand-sky shadow-[0_1px_2px_rgba(31,42,97,0.06)]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />
            </svg>
          </span>
          <div>
            <p className="text-[12px] font-semibold text-muted">예상 적설량</p>
            <p className={`text-[20px] leading-tight font-bold tabular-nums ${forecast ? "text-brand-navy" : "text-[#b3c0d6]"}`}>
              {forecast?.amountCm ?? "—"}
              <span className="ml-0.5 text-[13px] font-semibold">cm</span>
            </p>
          </div>
          {!forecast && (
            <Link href="/weather" className="ml-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-muted hover:bg-white/70 hover:text-brand-navy">
              기상알림 →
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

/** 오른쪽 아래 옅은 산 그림(장식) */
function Mountains() {
  return (
    <svg className="pointer-events-none absolute right-0 bottom-0 -z-10 h-full w-[60%]" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 120 C 120 70 200 60 290 80 C 360 95 420 50 500 45 C 550 42 580 55 600 60 L600 120 Z" fill="#d7e5f5" opacity="0.55" />
      <path d="M80 120 C 180 95 260 90 340 100 C 420 110 480 85 600 90 L600 120 Z" fill="#c8dbf1" opacity="0.55" />
    </svg>
  );
}
