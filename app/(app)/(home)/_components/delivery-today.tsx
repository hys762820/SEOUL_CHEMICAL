// 오늘 배차 카드(넓은 화면 오른쪽 세로 칸). 2026-12-06 홈 전체 다시 디자인: 다른 카드와 같은 구조(요약 한 줄 → 작은 제목 + 목록).
//   요약(2026-12-08 다시 디자인): 원형 진행(끝난 %) + '배송 완료 N / 전체곳' + 상태 표시(오늘 N회전 · 실패 · 미전달/모두 전달함)
//   실제 화면(기사별 값 없음)의 오늘 현황은 숫자 타일 2×2(예정 · 완료 · 실패 · 미전달)
//   기사별 진행: 기사 · 곳마다 칸을 나눈 진행 막대 · 끝난 곳/전체 · 차 · 회전 · 다음 배송, 오른쪽 상태 글자(출발 전 / 배송 중 / 배송 끝 / 미전달)
//   다음 배송: 남은 곳 가까운 순(화면 높이 820px 이상일 때만)
//   맨 아래: 배송 시간대 줄(delivery-timeline.tsx)
// 값은 배차의 public.ts(getDeliveryToday)만 부른다. 지금 배차 함수에는 기사별 회전(trips)과 곳별 시각(stops)이 없어,
//   실제 화면에서는 기사별 진행 대신 '오늘 현황' 목록을 보여 준다 → 배차 담당에게 두 값을 요청했다(home.md).
//   예시 화면(?preview=1)과 오늘 배차가 없을 때는 가짜 값(가명)으로 다 채운 모습을 보여 준다.

import Link from "next/link";
import { getDeliveryToday, type DeliveryToday } from "../../quote/delivery/_lib/public";
import { attempt } from "../_lib/attempt";
import { seoulToday, shortDate } from "../_lib/format";
import { previewDelivery, type DeliveryStop, type DeliveryTrip } from "../_lib/preview";
import { Card, LoadFailed } from "./card";
import { PreviewToggle } from "./preview-toggle";
import { DELIVERY_COLOR as C, DELIVERY_TAG as TAG } from "./delivery-colors";
import { DeliverySummary } from "./delivery-tiles";
import { DeliveryTimeline } from "./delivery-timeline";

type Delivery = DeliveryToday & { stops_?: DeliveryStop[]; trips_?: DeliveryTrip[] };

export async function DeliveryTodayCard({ className = "", preview = false, delay = 0 }: { className?: string; preview?: boolean; delay?: number }) {
  const real = preview ? null : await attempt<Delivery>("오늘 배차", () => getDeliveryToday());
  // 오늘 실제 배차가 없으면(배차 전) 배차가 연동됐을 때의 모습을 예시(가명) 값으로 보여 준다(2026-12-05 담당자 요청).
  // 실제 값과 섞지 않고, 카드 제목 옆 '예시'와 안내 줄로 분명히 알린다.
  const sample = preview || (real?.ok === true && !real.value.planned);
  const delivery = sample ? { ok: true as const, value: previewDelivery(seoulToday()) as Delivery } : real!;
  const d = delivery.ok ? delivery.value : null;
  return (
    <Card
      icon="delivery"
      title="오늘 배차"
      meta={sample ? "예시" : d ? `${shortDate(d.date)} 기준` : undefined}
      action={<PreviewToggle preview={preview} />}
      href={d ? d.href : "/quote/delivery"}
      linkLabel="배차"
      className={className}
      delay={delay}
      // 위 칸(머리 + 요약): 넓은 화면에서 아래 끝을 옆 '업계 주요 뉴스' 카드 아래 끝에 맞춘다(2026-12-09 담당자 요청)
      lead={
        <>
          {/* '오늘은 아직 배차가 없어 예시…' · '배차하러 가기' 줄은 뺐다(2026-12-09 담당자 요청). 예시면 카드 머리에 '예시'가 붙는다 */}
          {!d ? (
            <LoadFailed>배차를 불러오지 못했습니다.</LoadFailed>
          ) : !d.planned ? (
            <div className="flex flex-1 flex-wrap items-center gap-3 rounded-2xl bg-[#f6f8fb] px-4 py-5">
              <p className="text-[14px] font-semibold text-muted">오늘은 아직 배차하지 않았습니다.</p>
            </div>
          ) : (
            <>
              {/* 요약 한 곳: [원형] | [배송 완료 N / 전체] | [오늘 회전 · 배송실패 · 미전달], 누르면 팝업(delivery-tiles.tsx). 예전 네 칸은 같은 값이 겹쳐 뺐다 */}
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
              {/* 요약 칸은 늘리지 않고(2026-12-09: 면적 줄임) 남는 높이에서 시간대를 위아래 가운데에 */}
              <div className="mt-3 flex flex-1 flex-col justify-center border-t border-line-soft py-1.5">
                <DeliveryTimeline stops={d.stops_ ?? []} href={d.href} />
              </div>
            </>
          )}
        </>
      }
    >
      {d?.planned && <DeliveryBody d={d} />}
    </Card>
  );
}

/** 아래 칸: 기사별 진행 */
function DeliveryBody({ d }: { d: Delivery }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 기사별 진행: 기사마다 이름 · 차 · 상태, 진행 막대 · 끝난 곳/전체, 다음 배송(2026-12-09 더 잘 보이게).
          실제 화면은 배차 public.ts 에 기사별 값이 아직 없어 안내만(배차 담당에게 요청, home.md) */}
      <div className="flex min-h-0 flex-1 flex-col">
        <p className="mb-1.5 flex items-center justify-between text-[12px] font-semibold text-faint">
          기사별 진행
          {d.trips_ && <span className="font-normal tabular-nums">{d.trips_.length}명</span>}
        </p>
        {d.trips_ ? (
          // 목록 높이가 카드 높이를 늘리지 않게(한 화면 유지): 남는 높이 안에서만 보이고 넘치면 안에서 내린다
          <div className="relative min-h-[96px] flex-1">
            <ul className="absolute inset-0 grid content-start gap-1.5 overflow-y-auto [scrollbar-width:thin]">
              {d.trips_.map((t) => (
                <TripRow key={`${t.driver}-${t.trip}`} t={t} href={d.href} />
              ))}
            </ul>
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
  );
}

/** 작은 상태 표시 */
function Chip({ tone, children }: { tone: "neutral" | "done" | "lime" | "warn" | "bad"; children: React.ReactNode }) {
  const cls = {
    neutral: "border-line bg-white text-muted",
    done: `border-transparent ${TAG.done}`,
    lime: `border-transparent ${TAG.driving}`,
    warn: `border-transparent ${TAG.unsent}`,
    bad: `border-transparent ${TAG.failed}`,
  }[tone];
  return <span className={`inline-flex h-[22px] items-center rounded-full border px-2 text-[11.5px] font-bold whitespace-nowrap ${cls}`}>{children}</span>;
}

/** 기사 상태(2026-12-09 담당자 요청 문구 · 색): 배송완료 하늘 · 배송중 연두 · 출발 전 회색 · 미전달 주황 */
const STATUS: Record<DeliveryTrip["status"], { label: string; tone: "neutral" | "done" | "lime" }> = {
  ready: { label: "출발 전", tone: "neutral" },
  driving: { label: "배송중", tone: "lime" },
  finished: { label: "배송완료", tone: "done" },
};

/**
 * 기사 한 명의 회전(2026-12-09 더 잘 보이게): 왼쪽 둥근 이름표,
 * 위 줄 = 기사(14px) · 차 · 다음 배송(시각 굵게) · 오른쪽 상태, 아래 줄 = 진행 막대(완료 하늘 · 실패 분홍) · 끝난 수/전체 · 실패.
 */
function TripRow({ t, href }: { t: DeliveryTrip; href: string }) {
  const st = t.sent ? STATUS[t.status] : { label: "미전달", tone: "warn" as const };
  const pct = (n: number) => `${t.stops > 0 ? (n / t.stops) * 100 : 0}%`;
  const short = t.driver.replace(/^기사\s*/, "").slice(0, 2) || t.driver.slice(0, 1);
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center gap-3 rounded-xl border border-line-soft bg-white px-3 py-2 transition-colors hover:border-[#cfd8e6] hover:bg-[#f8fafd]"
      >
        <span className="flex size-9 flex-none items-center justify-center rounded-full bg-[#eef3fa] text-[13px] font-extrabold text-brand-navy" aria-hidden="true">
          {short}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="flex-none text-[14px] font-bold text-ink group-hover:text-brand-navy">{t.driver}</span>
            <span className="min-w-0 truncate text-[12px] text-muted tabular-nums">
              <span className="text-faint">
                {t.vehicle} · {t.trip}회전
              </span>
              {/* 다음 배송이 있을 때만(다 마쳤으면 오른쪽 '배송완료' 표시로 충분해 '배송 모두 마침'은 뺐다) */}
              {t.next && (
                <>
                  <span className="text-faint"> · </span>
                  {t.status === "ready" ? "첫 배송" : "다음"} <b className="font-bold text-ink">{t.next.time}</b> {t.next.place}
                </>
              )}
            </span>
            <span className="ml-auto flex-none">
              <Chip tone={st.tone}>{st.label}</Chip>
            </span>
          </span>
          <span className="mt-2 flex items-center gap-2.5">
            <span className="flex h-1 flex-1 gap-px overflow-hidden rounded-full" style={{ background: C.track }} aria-hidden="true">
              <span className="rounded-full" style={{ width: pct(t.done), background: C.done }} />
              <span className="rounded-full" style={{ width: pct(t.failed), background: C.failed }} />
            </span>
            <span className="flex-none text-[12px] font-bold text-ink tabular-nums">
              {t.done}
              <span className="font-semibold text-faint">/{t.stops}</span>
              {t.failed > 0 && <span className="ml-1.5 text-[#c2346a]">실패 {t.failed}</span>}
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}
