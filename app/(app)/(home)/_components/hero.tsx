// 홈 맨 위 띠(한 줄): 왼쪽 시계 카드(바늘 시계 + 큰 숫자 시각 · 날짜, clock.tsx), 오른쪽 관세환율 시세판(fx-strip.tsx).
// 바탕: 회사 대시보드 바탕(canvas #f6f8fb)과 같은 결의 차분한 청회색(#eef2f8 → #e6ebf3) 위에 흰 카드들. 포인트는 회사 색(남색 · 하늘색)만 쓴다
//   (2026-12-06 담당자 요청: 아이보리는 회사 무드와 안 맞음. 앞서 남색 칠·파랑 그라데이션·파스텔·흰색·연하늘도 맞지 않았다).
// 높이: 화면이 높을수록 위아래 여백이 커진다(화면 높이 730px 에서 가장 낮음). 홈이 스크롤 없이 한 화면에 들어오게 한다(2026-12-06 담당자 요청: 띠를 아래로 더 넓게).
// snow: 눈 예보가 있을 때만 띠 위에 눈이 10초 내리는 층(snow.tsx). 인사말은 두지 않는다(2026-12-05 담당자 요청).

import { ClockCard } from "./clock";
import { styles } from "./motion-classes";

export function Hero({ dateLabel, now, snow, children }: { dateLabel: string; now: { h: number; m: number }; snow?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section
      className={`relative overflow-hidden rounded-[20px] border border-[#dbe2ec] bg-[linear-gradient(180deg,#eef2f8_0%,#e6ebf3_100%)] shadow-[0_1px_2px_rgba(16,24,64,0.04),0_12px_32px_-24px_rgba(31,42,97,0.35)] ${styles.reveal}`}
    >
      {snow}
      <div className="relative z-[1] flex flex-wrap items-center gap-x-6 gap-y-4 px-6 py-[clamp(9px,calc((100dvh_-_730px)/3_+_9px),26px)] max-[720px]:px-4">
        <ClockCard initial={now} dateLabel={dateLabel} />
        <div className="min-w-0 basis-[900px] grow">{children}</div>
      </div>
    </section>
  );
}
