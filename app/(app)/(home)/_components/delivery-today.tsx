// 오늘 배차 카드(넓은 화면 오른쪽 세로 칸, 두 줄 차지). 2026-12-09 다시 정리:
//   1) 요약 한 칸: [원형 진행] | [배송 완료 N / 전체] | [오늘 회전 · 배송실패 · 미전달], 누르면 팝업(delivery-tiles.tsx)
//   2) 배송 시간대(delivery-timeline.tsx)
//   3) 기사별 진행: 기사 · 차 · 회전 · 다음 배송 · 상태 · 진행 막대, 누르면 그 기사의 오늘 일정 팝업(delivery-drivers.tsx)
//   색은 delivery-colors.ts(완료 남색 · 배송중 연두 · 실패 분홍).
// 값은 배차의 public.ts(getDeliveryToday)만 부른다. 지금 배차 함수에는 기사별 회전(trips)과 곳별 시각(stops)이 없어
//   실제 화면에서는 기사별 진행 · 팝업 목록 대신 안내만 → 배차 담당에게 두 값을 요청했다(home.md).
//   예시 화면(?preview=1)과 오늘 배차가 없을 때는 가짜 값(가명)으로 다 채운 모습을 보여 준다.

import Link from "next/link";
import { getDeliveryToday, type DeliveryToday } from "../../quote/delivery/_lib/public";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { previewDelivery, type DeliveryStop, type DeliveryTrip } from "../_lib/preview";
import { Card, LoadFailed } from "./card";
import { PreviewToggle } from "./preview-toggle";
import { DriverList } from "./delivery-drivers";
import { DeliverySummary } from "./delivery-tiles";
import { DeliveryTimeline } from "./delivery-timeline";

type Delivery = DeliveryToday & { stops_?: DeliveryStop[]; trips_?: DeliveryTrip[] };

export async function DeliveryTodayCard({ className = "", preview = false, delay = 0 }: { className?: string; preview?: boolean; delay?: number }) {
  const real = preview ? null : await attempt<Delivery>("오늘 배차", () => getDeliveryToday());
  // 오늘 실제 배차가 없으면(배차 전) 배차가 연동됐을 때의 모습을 예시(가명) 값으로 보여 준다(2026-12-05 담당자 요청). 카드 머리에 '예시'.
  const sample = preview || (real?.ok === true && !real.value.planned);
  const delivery = sample ? { ok: true as const, value: previewDelivery(seoulToday()) as Delivery } : real!;
  const d = delivery.ok ? delivery.value : null;
  // 2026-12-09 담당자 요청: 요약 칸 높이를 줄이고 그만큼 아래 내용이 올라오게. 뉴스 카드 끝에 맞추던 위 칸(lead) 나눔은 뺐다
  return (
    <Card
      icon="delivery"
      title="오늘 배차"
      // 예시 화면이면 '예시 끄기' 버튼이 있어 '예시' 글자는 뺀다(겹침). 배차가 없어 예시를 보일 때만 '예시'
      meta={preview ? undefined : sample ? "예시" : d ? `${shortDate(d.date)} 기준` : undefined}
      action={<PreviewToggle preview={preview} />}
      href={d ? d.href : "/quote/delivery"}
      linkLabel="배차"
      className={className}
      delay={delay}
    >
      {!d ? (
        <LoadFailed>배차를 불러오지 못했습니다.</LoadFailed>
      ) : !d.planned ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#f6f8fb] px-4 py-5">
          <p className="text-[14px] font-semibold text-muted">오늘은 아직 배차하지 않았습니다.</p>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* 요약 한 곳: [원형] | [배송 완료 N / 전체] | [오늘 회전 · 배송실패 · 미전달], 누르면 팝업(delivery-tiles.tsx) */}
          <DeliverySummary
            done={d.done}
            failed={d.failed}
            total={d.stops}
            routes={d.routes}
            unsent={d.unsent}
            stops={d.stops_}
            trips={d.trips_}
            href={d.href}
          />
          {/* 남는 높이는 이 칸과 아래 기사 목록이 나눠 가진다(1 : 1.8). 시간대는 칸의 위아래 가운데 */}
          <div className="mt-3 flex flex-1 flex-col justify-center border-y border-line-soft py-2.5">
            <DeliveryTimeline stops={d.stops_ ?? []} href={d.href} />
          </div>
          {/* 기사별 진행: 줄을 누르면 그 기사의 오늘 일정 팝업(delivery-drivers.tsx).
              실제 화면은 배차 public.ts 에 기사별 값이 아직 없어 안내만(배차 담당에게 요청, home.md) */}
          <div className="mt-2.5 flex min-h-0 flex-[1.8] flex-col">
            <p className="mb-1.5 flex items-center justify-between text-[12px] font-semibold text-faint">
              기사별 진행
              {d.trips_ && <span className="font-normal tabular-nums">{d.trips_.length}명</span>}
            </p>
            {d.trips_ ? (
              // 화면이 낮아 넘치면 목록 안에서 내린다(한 화면 유지)
              <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
                <DriverList trips={d.trips_} stops={d.stops_} href={d.href} />
              </div>
            ) : (
              <p className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f6f8fb] px-3 py-2.5 text-[12px] text-muted">
                기사별 진행은 배차 화면에서 볼 수 있습니다.
                <Link href={d.href} className="ml-auto font-bold text-brand-navy hover:underline">
                  배차 화면 →
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
