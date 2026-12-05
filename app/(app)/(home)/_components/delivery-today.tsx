// 오늘 배차 카드(2줄 전체, 화면 아래까지): 위 = 진행 원(끝난 비율) + 숫자 4칸, 아래 = 배송 시간대 줄(맨 위 날씨 시간대 줄과 같은 모양).
// 시간대 줄: 곳마다 배송 시각 자리에 점(끝남 하늘 · 못 함 빨강 · 남음 흰 점, 다음 배송은 크게), '지금' 표시.
// 값은 배차의 public.ts(getDeliveryToday)만 부른다. 지금 배차 함수에는 곳별 시각이 없어 실제 화면에서는 점 없이 시각 눈금만 보인다.
//   → 배차 담당에게 stops(시각·곳·상태) 추가를 요청했다(home.md). 예시 화면(?preview=1)은 가짜 값으로 점까지 보여 준다.

import Link from "next/link";
import { getDeliveryToday, type DeliveryToday } from "../../quote/delivery/_lib/public";
import { attempt } from "../_lib/attempt";
import { num, seoulToday, shortDate } from "../_lib/format";
import { previewDelivery, type DeliveryStop } from "../_lib/preview";
import { Card, LoadFailed } from "./card";
import { Ring } from "./chart";

type Delivery = DeliveryToday & { stops_?: DeliveryStop[] };

export async function DeliveryTodayCard({ className = "", preview = false }: { className?: string; preview?: boolean }) {
  const delivery = preview ? { ok: true as const, value: previewDelivery(seoulToday()) as Delivery } : await attempt<Delivery>("오늘 배차", () => getDeliveryToday());
  return (
    <Card
      icon="delivery"
      title="오늘 배차"
      meta={preview ? "예시" : delivery.ok ? `${shortDate(delivery.value.date)} 기준` : undefined}
      href={delivery.ok ? delivery.value.href : "/quote/delivery"}
      linkLabel="배차"
      className={className}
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
    <div className="my-auto grid gap-3">
      <div className="flex items-center gap-6 max-[720px]:flex-col max-[720px]:items-stretch">
        <div className="flex flex-none items-center gap-3">
          <Ring ratio={ratio} center={`${Math.round(ratio * 100)}%`} size={72} stroke={8} />
          <div>
            <p className="text-[12px] font-semibold text-muted">배송 끝난 곳</p>
            <p className="text-[24px] leading-tight font-extrabold text-ink tabular-nums">
              {num(d.done)}
              <span className="text-[14px] font-bold text-faint"> / {num(d.stops)}곳</span>
            </p>
          </div>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-2 max-[560px]:grid-cols-2">
          <Metric label="오늘 배송 노선" value={d.routes} unit="노선" />
          <Metric label="배송할 곳" value={d.stops} unit="곳" />
          <Metric label="배송 못 한 곳" value={d.failed} unit="곳" alert={d.failed > 0 ? "bad" : undefined} />
          <Metric label="기사님께 안 보낸 노선" value={d.unsent} unit="개" alert={d.unsent > 0 ? "warn" : undefined} />
        </div>
      </div>
      <Timeline stops={d.stops_} />
    </div>
  );
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const toHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** 지금 서울 시각(분) */
function nowMin(): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return Number(p.hour) * 60 + Number(p.minute);
}

/** 배송 시간대 줄. 기본 08:00~18:00(곳이 그 밖이면 넓힌다), 2시간 눈금 */
function Timeline({ stops }: { stops?: DeliveryStop[] }) {
  const list = stops ?? [];
  const times = list.map((s) => toMin(s.time));
  const start = Math.min(8 * 60, ...times.map((t) => Math.floor(t / 120) * 120));
  const end = Math.max(18 * 60, ...times.map((t) => Math.ceil(t / 120) * 120));
  const pos = (min: number) => `${((min - start) / (end - start)) * 100}%`;
  const ticks = Array.from({ length: (end - start) / 120 + 1 }, (_, i) => start + i * 120);
  const now = nowMin();
  const next = list.find((s) => s.status === "pending");
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="font-bold text-ink">배송 시간대</span>
        <Key className="bg-brand-sky">끝남</Key>
        <Key className="bg-[#e0453b]">못 함</Key>
        <Key className="border-2 border-[#b9c4d6] bg-white">남음</Key>
        {next ? (
          <span className="ml-auto font-semibold text-brand-navy">
            다음 배송 <b className="tabular-nums">{next.time}</b> · {next.place}
          </span>
        ) : (
          list.length === 0 && <span className="ml-auto text-[11.5px] text-faint">곳별 배송 시각은 배차 화면에서 확인할 수 있습니다.</span>
        )}
      </div>
      {/* 선 + 곳 점 + 지금 표시. 아래 시각 눈금 */}
      <div className="relative mx-2 h-12">
        <span className="absolute inset-x-0 top-[18px] h-[2px] rounded bg-[#dfe6f1]" aria-hidden="true" />
        {now >= start && now <= end && (
          <span className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: pos(now) }} title={`지금 ${toHHMM(now)}`}>
            <span className="rounded bg-brand-navy px-1 text-[10px] leading-[14px] font-bold text-white">지금</span>
            <span className="h-[22px] w-[2px] bg-brand-navy/60" />
          </span>
        )}
        {list.map((s) => {
          const isNext = s === next;
          const dot =
            s.status === "done"
              ? "size-[11px] bg-brand-sky"
              : s.status === "failed"
                ? "size-[11px] bg-[#e0453b]"
                : isNext
                  ? "size-[16px] border-[3px] border-brand-sky bg-white shadow-[0_0_0_4px_rgba(28,150,204,0.15)]"
                  : "size-[11px] border-2 border-[#b9c4d6] bg-white";
          return (
            <span
              key={`${s.time}-${s.place}`}
              className={`absolute top-[19px] -translate-x-1/2 -translate-y-1/2 rounded-full ${dot}`}
              style={{ left: pos(toMin(s.time)) }}
              title={`${s.time} ${s.place} · ${s.status === "done" ? "끝남" : s.status === "failed" ? "못 함" : "남음"}`}
            />
          );
        })}
        {ticks.map((t) => (
          <span key={t} className="absolute top-[30px] -translate-x-1/2 text-[11.5px] text-faint tabular-nums" style={{ left: pos(t) }}>
            {toHHMM(t)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Key({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-full ${className}`} aria-hidden="true" />
      {children}
    </span>
  );
}

function Metric({ label, value, unit, alert }: { label: string; value: number; unit: string; alert?: "bad" | "warn" }) {
  const box = alert === "bad" ? "bg-[#fdf0ef]" : alert === "warn" ? "bg-[#fff6e5]" : "bg-[#f6f8fb]";
  const color = alert === "bad" ? "text-[#c0362c]" : alert === "warn" ? "text-[#b45d06]" : "text-ink";
  return (
    <div className={`min-w-0 rounded-xl px-3.5 py-2.5 ${box}`}>
      <span className="block truncate text-[12px] font-semibold text-muted">{label}</span>
      <span className={`mt-0.5 block text-[22px] leading-none font-extrabold tabular-nums ${color}`}>
        {num(value)}
        <span className="ml-0.5 text-[12px] font-bold text-faint">{unit}</span>
      </span>
    </div>
  );
}
