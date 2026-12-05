// 오늘 배차 카드(2열을 다 쓴다): 왼쪽 진행 원(배송 끝난 곳 / 전체), 오른쪽 숫자 칸 4개(노선 · 배송할 곳 · 못 한 곳 · 안 보낸 노선)와 진행 막대.
// 값은 배차의 public.ts(getDeliveryToday)만 부른다.

import Link from "next/link";
import { getDeliveryToday, type DeliveryToday } from "../../quote/delivery/_lib/public";
import { attempt } from "../_lib/attempt";
import { num, shortDate } from "../_lib/format";
import { Ring } from "./donut";
import { Card, LoadFailed } from "./ui";

export async function DeliveryCard() {
  const delivery = await attempt<DeliveryToday>("오늘 배차", () => getDeliveryToday());
  return (
    <Card
      icon="delivery"
      title="오늘 배차"
      meta={delivery.ok ? `${shortDate(delivery.value.date)} 기준` : undefined}
      href={delivery.ok ? delivery.value.href : "/quote/delivery"}
      linkLabel="배차"
      className="min-[1000px]:col-span-2"
    >
      {delivery.ok ? <DeliveryBody d={delivery.value} /> : <LoadFailed>배차를 불러오지 못했습니다.</LoadFailed>}
    </Card>
  );
}

function DeliveryBody({ d }: { d: DeliveryToday }) {
  if (!d.planned) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#f6f8fb] px-4 py-4">
        <p className="text-[14px] font-semibold text-muted">오늘은 아직 배차하지 않았습니다.</p>
        <Link href={d.href} className="ml-auto rounded-lg border border-line bg-white px-3 py-1.5 text-[12.5px] font-bold text-brand-navy hover:bg-[#f2f6fc]">
          배차하러 가기 →
        </Link>
      </div>
    );
  }
  const left = Math.max(d.stops - d.done - d.failed, 0);
  const pct = (n: number) => (d.stops > 0 ? `${(n / d.stops) * 100}%` : "0%");
  return (
    <div className="flex items-center gap-6 max-[640px]:flex-col max-[640px]:items-stretch">
      <div className="flex justify-center">
        <Ring ratio={d.stops > 0 ? d.done / d.stops : 0} center={`${num(d.done)}/${num(d.stops)}`} centerSub="배송 끝남" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="grid grid-cols-4 gap-2 max-[640px]:grid-cols-2">
          <Metric label="오늘 배송 노선" value={d.routes} unit="노선" />
          <Metric label="배송할 곳" value={d.stops} unit="곳" />
          <Metric label="배송 못 한 곳" value={d.failed} unit="곳" alert={d.failed > 0 ? "bad" : undefined} />
          <Metric label="기사님께 안 보낸 노선" value={d.unsent} unit="개" alert={d.unsent > 0 ? "warn" : undefined} />
        </div>
        {/* 진행 막대: 끝난 곳(하늘) · 못 한 곳(빨강) · 남은 곳(회색) */}
        <div className="mt-3 flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-[#eef1f6]" role="img" aria-label={`배송 끝난 곳 ${d.done}, 못 한 곳 ${d.failed}, 남은 곳 ${left}`}>
          {d.done > 0 && <span className="h-full bg-brand-sky" style={{ width: pct(d.done) }} title={`끝난 곳 ${d.done}곳`} />}
          {d.failed > 0 && <span className="h-full bg-[#e0453b]" style={{ width: pct(d.failed) }} title={`못 한 곳 ${d.failed}곳`} />}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand-sky" aria-hidden="true" />끝난 곳 <b className="text-ink tabular-nums">{num(d.done)}</b>
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#e0453b]" aria-hidden="true" />못 한 곳 <b className="text-ink tabular-nums">{num(d.failed)}</b>
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-[#d3d9e4]" aria-hidden="true" />남은 곳 <b className="text-ink tabular-nums">{num(left)}</b>
          </li>
        </ul>
      </div>
    </div>
  );
}

function Metric({ label, value, unit, alert }: { label: string; value: number; unit: string; alert?: "bad" | "warn" }) {
  const box = alert === "bad" ? "bg-[#fdf0ef]" : alert === "warn" ? "bg-[#fff6e5]" : "bg-[#f6f8fb]";
  const color = alert === "bad" ? "text-[#c0362c]" : alert === "warn" ? "text-[#b45d06]" : "text-ink";
  return (
    <div className={`min-w-0 rounded-xl px-3 py-2.5 ${box}`}>
      <span className="block truncate text-[11.5px] font-semibold text-muted">{label}</span>
      <span className={`block text-[22px] leading-tight font-extrabold tabular-nums ${color}`}>
        {num(value)}
        <span className="ml-0.5 text-[12px] font-bold text-faint">{unit}</span>
      </span>
    </div>
  );
}
