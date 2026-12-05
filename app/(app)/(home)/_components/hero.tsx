// 홈 맨 위 띠(한 줄): 왼쪽 날짜 · 인사말 · 지금 시각, 오른쪽 관세환율 시세판(fx-strip.tsx).
// 아래 카드들과 같은 흰 카드(흰 바탕 · 얇은 테두리 · 옅은 그림자). 색 면 없이 글씨와 환율 판만 돋보이게 한다(2026-12-05 담당자가 고름).

import { SHELL } from "./card";
import { Clock, Greeting } from "./clock";
import { styles } from "./motion-classes";

export function Hero({ dateLabel, now, children }: { dateLabel: string; now: { h: number; m: number }; children: React.ReactNode }) {
  return (
    <section className={`${SHELL} ${styles.reveal}`}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4 px-7 py-3.5 max-[720px]:px-5">
        <div className="flex-none">
          <p className="text-[12.5px] font-medium tracking-[0.02em] text-faint">{dateLabel}</p>
          <div className="mt-0.5 flex items-baseline gap-4">
            <h1 className="text-[24px] leading-tight font-bold tracking-[-0.035em] text-ink">
              <Greeting initialHour={now.h} />
            </h1>
            <p className="flex items-baseline gap-1 text-[24px] leading-none font-light tracking-[-0.03em] text-brand-navy/80">
              <Clock initial={now} />
              <span className="text-[11px] font-medium tracking-normal text-faint">서울</span>
            </p>
          </div>
        </div>
        <div className="min-w-0 basis-[900px] grow">{children}</div>
      </div>
    </section>
  );
}
