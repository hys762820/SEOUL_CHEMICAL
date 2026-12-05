// 홈 맨 위 남색 띠(한 줄): 왼쪽 날짜 · 인사말 · 지금 시각, 오른쪽 관세환율 유리 칸 네 개(fx-strip.tsx).
// 은은하게 움직이는 오로라 빛 + 가는 격자 무늬(장식). 홈에서 하나뿐인 어두운 면이다. 한 화면에 다 보이도록 높이를 낮게 잡는다.

import { Clock, Greeting } from "./clock";
import { styles } from "./motion-classes";

const BASE = [
  "radial-gradient(900px 300px at 88% -40%, rgba(28,150,204,0.55), transparent 62%)",
  "radial-gradient(700px 300px at 4% 150%, rgba(106,76,226,0.42), transparent 60%)",
  "linear-gradient(135deg, #0f173d 0%, #18245c 52%, #15386f 100%)",
].join(",");

/** 가는 격자(가운데가 가장 진하고 가장자리로 사라짐) */
const GRID = "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)";

export function Hero({ dateLabel, now, children }: { dateLabel: string; now: { h: number; m: number }; children: React.ReactNode }) {
  return (
    <section className={`relative isolate overflow-hidden rounded-[24px] text-white shadow-[0_24px_60px_-30px_rgba(15,23,61,0.8)] ${styles.reveal}`} style={{ backgroundImage: BASE }}>
      {/* 장식: 격자 · 천천히 떠다니는 빛 두 개 */}
      <span
        className="pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(70%_140%_at_70%_0%,black,transparent)]"
        style={{ backgroundImage: GRID, backgroundSize: "40px 40px" }}
        aria-hidden="true"
      />
      <span className="home-drift pointer-events-none absolute -top-48 right-[18%] -z-10 size-[420px] rounded-full bg-[radial-gradient(circle,rgba(64,190,255,0.35),transparent_65%)] blur-2xl" aria-hidden="true" />
      <span className="home-drift-slow pointer-events-none absolute -bottom-56 left-[22%] -z-10 size-[460px] rounded-full bg-[radial-gradient(circle,rgba(140,110,255,0.28),transparent_65%)] blur-2xl" aria-hidden="true" />

      <div className="flex flex-wrap items-center gap-x-8 gap-y-4 px-7 py-3.5 max-[720px]:px-5">
        <div className="flex-none">
          <p className="text-[12.5px] font-medium tracking-[0.02em] text-white/55">{dateLabel}</p>
          <div className="mt-0.5 flex items-baseline gap-4">
            <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.035em]">
              <Greeting initialHour={now.h} />
            </h1>
            <p className="flex items-baseline gap-1 text-[24px] leading-none font-extralight tracking-[-0.03em] text-white/90">
              <Clock initial={now} />
              <span className="text-[11px] font-medium tracking-normal text-white/45">서울</span>
            </p>
          </div>
        </div>
        <div className="min-w-0 basis-[900px] grow">{children}</div>
      </div>
    </section>
  );
}
