// 오늘 배차 카드(넓은 화면 오른쪽 세로 칸, 2026-12-06 담당자가 준 그림대로): 위 = 큰 진행 원(끝난 비율, 차오름) · 'N곳 중 N곳 배송 완료' · 기사님께 미전달 알약,
// 가운데 = 옅은 회색 상자에 숫자 3칸(오늘 배송 회전 · 배송 예정 곳 · 배송 실패 곳), 아래 = 배송 시간대 줄(delivery-timeline.tsx).
// 값은 배차의 public.ts(getDeliveryToday)만 부른다. 오늘 배차가 없으면 예시(가명) 값과 안내 줄을 보여 준다. 지금 배차 함수에는 곳별 시각이 없어 실제 화면에서는 점 없이 눈금·'지금'만 보인다.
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
  const real = preview ? null : await attempt<Delivery>("오늘 배차", () => getDeliveryToday());
  // 오늘 실제 배차가 없으면(배차 전) 배차가 연동됐을 때의 모습을 예시(가명) 값으로 보여 준다(2026-12-05 담당자 요청).
  // 실제 값과 섞지 않고, 카드 제목 옆 '예시'와 안내 줄로 분명히 알린다.
  const sample = preview || (real?.ok === true && !real.value.planned);
  const delivery = sample ? { ok: true as const, value: previewDelivery(seoulToday()) as Delivery } : real!;
  return (
    <Card
      icon="delivery"
      title="오늘 배차"
      meta={sample ? "예시" : delivery.ok ? `${shortDate(delivery.value.date)} 기준` : undefined}
      href={delivery.ok ? delivery.value.href : "/quote/delivery"}
      linkLabel="배차"
      className={className}
      delay={delay}
    >
      {!preview && sample && (
        <p className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-[#fff7e6] px-3 py-1.5 text-[12px] font-semibold text-[#8a5300]">
          오늘은 아직 배차가 없어 예시(가명)로 보여 드립니다.
          <Link href="/quote/delivery" className="ml-auto font-bold text-[#6b4000] underline-offset-2 hover:underline">
            배차하러 가기 →
          </Link>
        </p>
      )}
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
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-wrap items-center justify-center gap-x-7 gap-y-3 py-1">
        <AnimatedRing ratio={ratio} size={120} stroke={11} labelClassName="text-[26px] tracking-[-0.03em] text-brand-navy">
          <CountUp value={Math.round(ratio * 100)} />
          <span className="text-[16px]">%</span>
        </AnimatedRing>
        <div className="min-w-0">
          <p className="text-[19px] font-bold tracking-[-0.025em] text-ink tabular-nums">
            {d.stops}곳 중 <CountUp value={d.done} />곳 배송 완료
          </p>
          {/* 배차 화면의 말에 맞춰 '노선' 대신 '회전'(2026-12-06 배차 담당 요청) */}
          {d.unsent > 0 ? (
            <Link
              href={d.href}
              className="mt-3 flex items-center gap-2 rounded-lg bg-[#fff6e3] px-3 py-2 text-[12.5px] font-semibold text-[#8a5300] transition-colors hover:bg-[#ffefcc] focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              <span className="size-1.5 flex-none rounded-full bg-[#f0a91a]" aria-hidden="true" />
              기사님께 미전달
              <b className="ml-auto pl-4 text-[13.5px] text-[#a85d00] tabular-nums">{d.unsent}회전</b>
              <span aria-hidden="true">›</span>
            </Link>
          ) : (
            <p className="mt-3 flex items-center gap-2 rounded-lg bg-[#eaf6ef] px-3 py-2 text-[12.5px] font-semibold text-[#21794a]">
              <span className="size-1.5 flex-none rounded-full bg-[#2fa866]" aria-hidden="true" />
              기사님께 모두 전달함
            </p>
          )}
        </div>
      </div>
      <Stats className="rounded-xl bg-[#f4f6f9] py-4 divide-[#e1e6ee]!">
        <Stat label="오늘 배송" value={d.routes} unit="회전" />
        <Stat label="배송 예정" value={d.stops} unit="곳" />
        <Stat label="배송 실패" value={d.failed} unit="곳" tone={d.failed > 0 ? "bad" : undefined} />
      </Stats>
      <DeliveryTimeline stops={d.stops_ ?? []} href={d.href} />
    </div>
  );
}
