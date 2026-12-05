// 강설 예보 카드(홈의 '오늘 운영' 줄 왼쪽). 홈에서 하나뿐인 남색 카드로, 회사 일의 중심인 강설 예보에 눈이 먼저 가게 한다.
// 기상알림이 홈 값(app/(app)/weather/_lib/public.ts)을 내놓으면 forecast 로 받아 채운다. 그 전에는 "받은 예보 없음" + 시간대 눈금만 보인다.

import Link from "next/link";
import { Icon, OpenLink } from "./card";
import { styles } from "./motion-classes";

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

/** 바탕의 눈송이 점(장식) */
const SNOW_DOTS = [
  "radial-gradient(circle at 12% 22%, rgba(255,255,255,0.55) 0 1.2px, transparent 1.8px)",
  "radial-gradient(circle at 34% 68%, rgba(255,255,255,0.35) 0 1px, transparent 1.6px)",
  "radial-gradient(circle at 58% 18%, rgba(255,255,255,0.45) 0 1.4px, transparent 2px)",
  "radial-gradient(circle at 78% 52%, rgba(255,255,255,0.3) 0 1px, transparent 1.6px)",
  "radial-gradient(circle at 90% 12%, rgba(255,255,255,0.5) 0 1.2px, transparent 1.8px)",
].join(",");

export function WeatherCard({ forecast, delay = 0, className = "" }: { forecast: HeroForecast | null; delay?: number; className?: string }) {
  const timeline = forecast?.timeline ?? EMPTY_TIMES.map((time) => ({ time, label: "", now: false, main: false }));
  return (
    <section
      className={`group/card relative flex min-w-0 flex-col overflow-hidden rounded-[18px] bg-[linear-gradient(145deg,#1b2557_0%,#22397a_55%,#1a6aa3_115%)] text-white shadow-[0_18px_40px_-22px_rgba(27,37,87,0.75)] ${styles.reveal} ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* 장식: 눈송이 점(160px 마다 반복) + 오른쪽 위 큰 눈 결정 */}
      <span className="pointer-events-none absolute inset-0" style={{ backgroundImage: SNOW_DOTS, backgroundSize: "160px 120px" }} aria-hidden="true" />
      <Icon name="snow" size={150} className="pointer-events-none absolute -top-8 -right-8 text-white/[0.07]" />

      <header className="relative flex items-center gap-2 px-5 pt-4">
        <Icon name="snow" size={16} className="text-[#9fd6f2]" />
        <h2 className="text-[15px] font-bold tracking-[-0.02em]">강설 예보</h2>
        <span className="min-w-0 truncate text-[12px] text-white/55">{forecast?.region ?? "기상알림"}</span>
        <OpenLink href="/weather" label="기상알림" tone="dark" />
      </header>

      <div className="relative flex flex-1 flex-col px-5 pt-2 pb-4">
        {forecast ? (
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[12px] font-medium text-white/60">강설 시작 예상</p>
              <p className="text-[44px] leading-none font-light tracking-[-0.03em] tabular-nums">{forecast.startAt}</p>
            </div>
            <div className="text-right">
              <p className="text-[12px] font-medium text-white/60">예상 적설량</p>
              <p className="text-[26px] leading-none font-light tabular-nums">
                {forecast.amountCm}
                <span className="ml-1 text-[13px] text-white/60">cm</span>
              </p>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-[20px] leading-snug font-semibold tracking-[-0.02em]">받은 강설 예보가 없습니다</p>
            <Link
              href="/weather"
              className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/12 px-3 py-1 text-[12px] font-semibold text-white/85 ring-1 ring-white/15 transition hover:bg-white/20 hover:text-white"
            >
              기상알림 열기 →
            </Link>
          </div>
        )}

        {/* 시간대 줄 */}
        <ol className="relative mt-auto grid pt-4" style={{ gridTemplateColumns: `repeat(${timeline.length}, minmax(0, 1fr))` }} aria-label="시간대별 강설 예보">
          <span className="absolute top-[21px] h-px bg-white/25" style={{ left: `${50 / timeline.length}%`, right: `${50 / timeline.length}%` }} aria-hidden="true" />
          {timeline.map((t) => (
            <li key={t.time} className="relative flex flex-col items-center text-center">
              <span
                className={`relative rounded-full ${t.main ? `size-[13px] border-[3px] border-[#7cc8ee] bg-white ${styles.pulseSky}` : "mt-[2px] size-[8px] bg-white/70"}`}
              />
              <span className={`mt-1.5 text-[11px] tabular-nums ${t.main ? "font-bold text-white" : "text-white/55"}`}>{t.time}</span>
              {t.label && <span className="text-[10.5px] text-white/60">{t.now ? "지금" : t.label}</span>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
