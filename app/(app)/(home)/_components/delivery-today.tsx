// 오늘 배차 카드(오늘 운영 줄 오른쪽 2칸): 위 = 진행 원(끝난 비율, 차오름) · 배송 끝난 곳 · 숫자 4칸(가는 세로선으로 나눔), 아래 = 배송 시간대 줄(delivery-timeline.tsx).
// 값은 배차의 public.ts(getDeliveryToday)만 부른다. 지금 배차 함수에는 곳별 시각이 없어 실제 화면에서는 점 없이 눈금·'지금'만 보인다.
//   → 배차 담당에게 stops(시각·곳·상태) 추가를 요청했다(home.md). 예시 화면(?preview=1)은 가짜 값으로 점까지 보여 준다.

import Link from "next/link";
import { getDeliveryToday, type DeliveryToday } from "../../quote/delivery/_lib/public";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { previewDelivery, type DeliveryStop } from "../_lib/preview";
import { Card, LoadFailed, Stat, Stats } from "./card";
import { DeliveryTimeline } from "./delivery-timeline";
import { AnimatedRing, CountUp } from "./motion";

type Delivery = DeliveryToday & { stops_?: DeliveryStop[] };

export async function DeliveryTodayCard({ className = "", preview = false, delay = 0 }: { className?: string; preview?: boolean; delay?: number }) {
  const delivery = preview ? { ok: true as const, value: previewDelivery(seoulToday()) as Delivery } : await attempt<Delivery>("오늘 배차", () => getDeliveryToday());
  return (
    <Card
      icon="delivery"
      title="오늘 배차"
      meta={preview ? "예시" : delivery.ok ? `${shortDate(delivery.value.date)} 기준` : undefined}
      href={delivery.ok ? delivery.value.href : "/quote/delivery"}
      linkLabel="배차"
      className={className}
      delay={delay}
    >
      {delivery.ok ? <DeliveryBody d={delivery.value} /> : <LoadFailed>배차를 불러오지 못했습니다.</LoadFailed>}
    </Card>
  );
}

function DeliveryBody({ d }: { d: Delivery }) {
  if (!d.planned) {
    return (
      <div className="my-auto flex flex-wrap items-center gap-3 rounded-xl bg-[#f6f8fb] px-4 py-5">
        <p className="text-[14px] font-semibold text-muted">오늘은 아직 배차하지 않았습니다.</p>
        <Link href={d.href} className="ml-auto rounded-lg border border-line bg-white px-3 py-1.5 text-[12.5px] font-bold text-brand-navy hover:bg-[#f2f6fc]">
          배차하러 가기 →
        </Link>
      </div>
    );
  }
  const ratio = d.stops > 0 ? d.done / d.stops : 0;
  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <div className="flex items-center gap-6 max-[720px]:flex-col max-[720px]:items-stretch">
        <div className="flex flex-none items-center gap-4 border-line-soft pr-6 min-[721px]:border-r">
          <AnimatedRing ratio={ratio} size={68} stroke={7}>
            <CountUp value={Math.round(ratio * 100)} />
            <span className="text-[11px] text-faint">%</span>
          </AnimatedRing>
          <div>
            <p className="text-[12px] font-medium text-muted">배송 끝난 곳</p>
            <p className="mt-1 text-[28px] leading-none font-bold tracking-[-0.02em] text-ink tabular-nums">
              <CountUp value={d.done} />
              <span className="ml-1 text-[14px] font-semibold tracking-normal text-faint">/ {d.stops}곳</span>
            </p>
          </div>
        </div>
        <Stats className="min-w-0 flex-1 max-[560px]:!grid-flow-row max-[560px]:grid-cols-2 max-[560px]:gap-y-3 max-[560px]:divide-x-0 max-[560px]:[&>*]:!pl-0">
          <Stat label="오늘 배송 노선" value={d.routes} unit="노선" />
          <Stat label="배송할 곳" value={d.stops} unit="곳" />
          <Stat label="배송 못 한 곳" value={d.failed} unit="곳" tone={d.failed > 0 ? "bad" : undefined} />
          <Stat label="기사님께 안 보낸 노선" value={d.unsent} unit="개" tone={d.unsent > 0 ? "warn" : undefined} />
        </Stats>
      </div>
      <DeliveryTimeline stops={d.stops_ ?? []} />
    </div>
  );
}
