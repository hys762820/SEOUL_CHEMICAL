// 오늘 배차 카드(넓은 화면 오른쪽 세로 칸). 2026-12-06 담당자 요청으로 다시 짬: 차지한 자리만큼 쓸모 있는 정보를 보여 준다.
//   위: 요약 한 줄 — 작은 진행 원(끝난 비율) · 'N곳 중 N곳 배송 완료' · 작은 표(오늘 N회전 · 실패 N곳 · 기사님께 미전달 N회전)
//   가운데: 기사별 진행 — 기사 · 차 · 회전, 상태 표(출발 전 / 배송 중 / 끝 / 미전달), 곳마다 칸을 나눈 진행 막대, 다음 배송 시각 · 곳
//   그 아래: 다음 배송 목록(남은 곳 가까운 순, 화면이 높을 때만)
//   맨 아래: 배송 시간대 줄(delivery-timeline.tsx)
// 값은 배차의 public.ts(getDeliveryToday)만 부른다. 지금 배차 함수에는 기사별 회전(trips)과 곳별 시각(stops)이 없어,
//   실제 화면에서는 기사별 진행 대신 숫자 네 칸을 보여 준다 → 배차 담당에게 두 값을 요청했다(home.md).
//   예시 화면(?preview=1)과 오늘 배차가 없을 때는 가짜 값(가명)으로 다 채운 모습을 보여 준다.

import Link from "next/link";
import { getDeliveryToday, type DeliveryToday } from "../../quote/delivery/_lib/public";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { previewDelivery, type DeliveryStop, type DeliveryTrip } from "../_lib/preview";
import { Card, LoadFailed } from "./card";
import { DeliveryTimeline } from "./delivery-timeline";
import { AnimatedRing, CountUp } from "./motion";

type Delivery = DeliveryToday & { stops_?: DeliveryStop[]; trips_?: DeliveryTrip[] };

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
        <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-[#fff7e6] px-3 py-1.5 text-[12px] font-semibold text-[#8a5300]">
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
  const pending = (d.stops_ ?? []).filter((s) => s.status === "pending");
  return (
    <div className="flex flex-1 flex-col">
      {/* 요약 한 줄 */}
      <div className="flex items-center gap-4">
        <AnimatedRing ratio={ratio} size={64} stroke={7} labelClassName="text-[15px] tracking-[-0.02em] text-brand-navy">
          <CountUp value={Math.round(ratio * 100)} />
          <span className="text-[10.5px]">%</span>
        </AnimatedRing>
        <div className="min-w-0">
          <p className="text-[17px] font-bold tracking-[-0.025em] text-ink tabular-nums">
            {d.stops}곳 중 <CountUp value={d.done} />곳 배송 완료
          </p>
          {/* 배차 화면의 말에 맞춰 '노선' 대신 '회전'(2026-12-06 배차 담당 요청) */}
          <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11.5px] font-semibold tabular-nums">
            <span className="rounded-full bg-[#f1f4f9] px-2 leading-[22px] text-muted">오늘 {d.routes}회전</span>
            <span className={`rounded-full px-2 leading-[22px] ${d.failed > 0 ? "bg-[#fdecea] text-[#c0362c]" : "bg-[#f1f4f9] text-muted"}`}>실패 {d.failed}곳</span>
            {d.unsent > 0 ? (
              <Link href={d.href} className="rounded-full bg-[#fff4de] px-2 leading-[22px] text-[#8a5300] transition-colors hover:bg-[#ffecc4]">
                기사님께 미전달 {d.unsent}회전 ›
              </Link>
            ) : (
              <span className="rounded-full bg-[#eaf6ef] px-2 leading-[22px] text-[#21794a]">모두 전달함</span>
            )}
          </p>
        </div>
      </div>

      {d.trips_ ? (
        <>
          <Section title="기사별 진행" right={`${d.trips_.length}명`}>
            <ul className="divide-y divide-line-soft">
              {d.trips_.map((t) => (
                <TripRow key={`${t.driver}-${t.trip}`} t={t} href={d.href} />
              ))}
            </ul>
          </Section>
          {pending.length > 0 && (
            // 다음 배송: 자리가 넉넉할 때(화면 높이 820px 이상)만
            <Section title="다음 배송" right={`남은 ${pending.length}곳`} className="[@media(max-height:820px)]:hidden">
              <ul className="space-y-0.5">
                {pending.slice(0, 3).map((s) => (
                  <li key={`${s.time}-${s.place}`} className="flex items-center gap-2.5 py-1 text-[12.5px]">
                    <span className="w-11 flex-none font-bold text-brand-navy tabular-nums">{s.time}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{s.place}</span>
                    <span className="flex-none text-[11px] text-faint">{d.trips_?.find((t) => t.next?.place === s.place)?.driver ?? ""}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </>
      ) : (
        // 기사별 값이 아직 없으면(실제 화면) 숫자 네 칸
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Tile label="오늘 배송" value={d.routes} unit="회전" />
          <Tile label="배송 예정" value={d.stops} unit="곳" />
          <Tile label="배송 완료" value={d.done} unit="곳" />
          <Tile label="배송 실패" value={d.failed} unit="곳" bad={d.failed > 0} />
          <p className="col-span-2 mt-1 text-[11.5px] text-faint">기사별 진행(회전 · 다음 배송)은 배차 값이 연결되면 여기에 보입니다. 모양은 [예시 화면]에서 볼 수 있습니다.</p>
        </div>
      )}

      <div className="mt-auto pt-3">
        <DeliveryTimeline stops={d.stops_ ?? []} href={d.href} />
      </div>
    </div>
  );
}

function Section({ title, right, className = "", children }: { title: string; right?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`mt-4 ${className}`}>
      <p className="mb-1 flex items-center justify-between text-[12px] font-semibold text-muted">
        {title}
        {right && <span className="text-[11px] font-normal text-faint tabular-nums">{right}</span>}
      </p>
      {children}
    </div>
  );
}

const STATUS: Record<DeliveryTrip["status"], { label: string; tone: string }> = {
  ready: { label: "출발 전", tone: "bg-[#f1f4f9] text-muted" },
  driving: { label: "배송 중", tone: "bg-brand-sky-pale text-brand-sky" },
  finished: { label: "배송 끝", tone: "bg-[#eaf6ef] text-[#21794a]" },
};

/** 기사 한 명의 회전: 이름 · 차 · 회전 · 상태 표, 곳마다 칸을 나눈 진행 막대 · 끝난 곳 수, 다음 배송 */
function TripRow({ t, href }: { t: DeliveryTrip; href: string }) {
  const st = t.sent ? STATUS[t.status] : { label: "미전달", tone: "bg-[#fff4de] text-[#8a5300]" };
  const cells = Array.from({ length: t.stops }, (_, i) => (i < t.done ? "done" : i < t.done + t.failed ? "failed" : "pending"));
  return (
    <li>
      <Link href={href} className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-[clamp(6px,calc((100dvh_-_750px)/16_+_6px),10px)] transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky">
        <span className="grid size-8 flex-none place-items-center rounded-full bg-[#eef2f8] text-[12px] font-bold text-brand-navy" aria-hidden="true">
          {t.driver.slice(-1)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13.5px] font-bold text-ink group-hover:text-brand-navy">{t.driver}</span>
            <span className="flex-none text-[11.5px] text-faint">
              {t.vehicle} · {t.trip}회전
            </span>
            <span className={`ml-auto flex-none rounded-full px-2 text-[11px] leading-[19px] font-bold ${st.tone}`}>{st.label}</span>
          </span>
          {/* 곳마다 한 칸: 끝남 하늘 · 못 함 빨강 · 남음 회색 */}
          <span className="mt-1.5 flex items-center gap-2">
            <span className="flex h-1.5 flex-1 gap-[2px]" aria-hidden="true">
              {cells.map((c, i) => (
                <span key={i} className={`flex-1 rounded-full ${c === "done" ? "bg-brand-sky" : c === "failed" ? "bg-[#e0453b]" : "bg-[#e4eaf3]"}`} />
              ))}
            </span>
            <span className="flex-none text-[11px] font-semibold text-muted tabular-nums">
              {t.done}/{t.stops}
            </span>
          </span>
          <span className="mt-1 block truncate text-[11.5px] text-faint tabular-nums">
            {t.next ? (
              <>
                {t.status === "ready" ? "첫 배송" : "다음"} <b className="font-semibold text-muted">{t.next.time}</b> · {t.next.place}
              </>
            ) : (
              "오늘 배송을 모두 마쳤습니다"
            )}
            {t.failed > 0 && <span className="ml-1.5 font-semibold text-[#c0362c]">· 못 한 곳 {t.failed}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Tile({ label, value, unit, bad = false }: { label: string; value: number; unit: string; bad?: boolean }) {
  return (
    <div className="rounded-xl bg-[#f6f8fb] px-4 py-3">
      <p className="text-[12px] font-medium text-muted">{label}</p>
      <p className={`mt-1 text-[22px] leading-none font-bold tabular-nums ${bad ? "text-[#d0352b]" : "text-ink"}`}>
        <CountUp value={value} />
        <span className="ml-1 text-[12px] font-semibold text-muted">{unit}</span>
      </p>
    </div>
  );
}
