// 홈 맨 위 띠(한 줄): 왼쪽 시계(큰 숫자) · 날짜, 가는 세로선, 오른쪽 관세환율 시세판(fx-strip.tsx).
// 옅은 하늘색 바탕(흰 카드들 사이에서 구분, 2026-12-06 담당자 요청) 위에 흰 환율 판. 인사말은 두지 않고 시계를 크게 보여 한눈에 구분되게 한다(2026-12-05 담당자 요청).

import { Clock } from "./clock";
import { styles } from "./motion-classes";

export function Hero({ dateLabel, now, children }: { dateLabel: string; now: { h: number; m: number }; children: React.ReactNode }) {
  return (
    <section
      className={`rounded-[20px] border border-[#c6def0] bg-[linear-gradient(180deg,#e3f1fb_0%,#d7eaf8_100%)] shadow-[0_1px_2px_rgba(16,24,64,0.04),0_12px_32px_-22px_rgba(28,150,204,0.45)] ${styles.reveal}`}
    >
      <div className="flex flex-wrap items-center gap-x-7 gap-y-4 px-6 py-3.5 max-[720px]:px-5">
        <div className="flex flex-none items-center gap-3.5 min-[1100px]:border-r min-[1100px]:border-[#bdd7ec] min-[1100px]:pr-7">
          <span className="grid size-12 flex-none place-items-center rounded-2xl bg-white text-brand-sky shadow-[0_1px_3px_rgba(28,150,204,0.18)]" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </span>
          <div>
            <p className="text-[34px] leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
              <Clock initial={now} />
            </p>
            <p className="mt-1.5 text-[12.5px] font-medium text-muted">
              {dateLabel}
              <span className="ml-1.5 text-faint">서울</span>
            </p>
          </div>
        </div>
        <div className="min-w-0 basis-[900px] grow">{children}</div>
      </div>
    </section>
  );
}
