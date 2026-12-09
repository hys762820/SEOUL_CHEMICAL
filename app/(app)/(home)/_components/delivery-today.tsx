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
import { Card, LoadFailed, Section, TONE } from "./card";
import { PreviewToggle } from "./preview-toggle";
import { DeliveryTiles } from "./delivery-tiles";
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
          {!preview && sample && (
            <p className={`mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-semibold ${TONE.warn}`}>
              오늘은 아직 배차가 없어 예시(가명)로 보여 드립니다.
              <Link href="/quote/delivery" className="ml-auto font-bold underline-offset-2 hover:underline">
                배차하러 가기 →
              </Link>
            </p>
          )}
          {d ? <Summary d={d} /> : <LoadFailed>배차를 불러오지 못했습니다.</LoadFailed>}
        </>
      }
    >
      {d?.planned && <DeliveryBody d={d} />}
    </Card>
  );
}

/** 요약(하늘 바탕): 큰 원형 진행(끝남 하늘 · 못 함 빨강) · '배송 완료 N / 전체곳' · 상태 표시. 위 칸 높이를 채운다 */
function Summary({ d }: { d: Delivery }) {
  if (!d.planned) {
    return (
      <div className="flex flex-1 flex-wrap items-center gap-3 rounded-2xl bg-[#f6f8fb] px-4 py-5">
        <p className="text-[14px] font-semibold text-muted">오늘은 아직 배차하지 않았습니다.</p>
        <Link href={d.href} className="ml-auto rounded-lg border border-line bg-white px-3 py-1.5 text-[12.5px] font-bold text-brand-navy hover:bg-[#f2f6fc]">
          배차하러 가기 →
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-gradient-to-br from-[#f3f8fd] to-[#eef3fa] px-4 py-4 text-center">
      <Ring done={d.done} failed={d.failed} total={d.stops} size={120} />
      <div>
        <p className="text-[12px] font-semibold text-muted">배송 완료</p>
        <p className="mt-0.5 leading-none font-extrabold tracking-[-0.03em] text-ink tabular-nums">
          <span className="text-[34px]">{d.done}</span>
          <span className="ml-1 text-[14px] font-semibold text-faint">/ {d.stops}곳</span>
        </p>
        <p className="mt-2 flex flex-wrap justify-center gap-1.5">
          {/* 배차 화면의 말에 맞춰 '노선' 대신 '회전'(2026-12-06 배차 담당 요청) */}
          <Chip tone="neutral">오늘 {d.routes}회전</Chip>
          {d.failed > 0 && <Chip tone="bad">실패 {d.failed}곳</Chip>}
          {d.unsent > 0 ? <Chip tone="warn">미전달 {d.unsent}회전</Chip> : <Chip tone="good">모두 전달함</Chip>}
        </p>
      </div>
    </div>
  );
}

/** 아래 칸: 오늘 현황 네 칸(누르면 팝업) · 기사별 진행 · 배송 시간대 */
function DeliveryBody({ d }: { d: Delivery }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 오늘 현황: 칸을 누르면 그 칸의 곳 · 회전이 팝업으로(2026-12-09 담당자 요청, delivery-tiles.tsx) */}
      {/* 위 칸(요약)과는 카드 사이 간격만큼 떨어져 있어 선 없이 작은 제목만 */}
      <div>
        <p className="mb-1 flex items-center justify-between text-[12px] font-semibold text-faint">
          오늘 현황
          <span className="font-normal">눌러서 보기</span>
        </p>
        <DeliveryTiles
          counts={{ planned: d.stops, done: d.done, failed: d.failed, unsent: d.unsent }}
          stops={d.stops_}
          trips={d.trips_}
          href={d.href}
        />
      </div>

      {/* 기사별 진행: 기사마다 둥근 이름표 · 차 · 회전 · 상태, 진행 막대, 다음 배송.
          실제 화면은 배차 public.ts 에 기사별 값이 아직 없어 안내만(배차 담당에게 요청, home.md) */}
      <Section title="기사별 진행" right={d.trips_ ? `${d.trips_.length}명` : undefined} className="flex min-h-0 flex-1 flex-col">
        {d.trips_ ? (
          // 목록 높이가 카드 높이를 늘리지 않게(한 화면 유지): 남는 높이 안에서만 보이고 넘치면 안에서 내린다
          <div className="relative mt-1 min-h-[96px] flex-1">
            <ul className="absolute inset-0 grid content-start gap-1 overflow-y-auto [scrollbar-width:thin]">
              {d.trips_.map((t) => (
                <TripRow key={`${t.driver}-${t.trip}`} t={t} href={d.href} />
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-1 flex flex-wrap items-center gap-2 rounded-xl bg-[#f6f8fb] px-3 py-2.5 text-[12px] text-muted">
            기사별 진행은 배차 화면에서 볼 수 있습니다.
            <Link href={d.href} className="ml-auto font-bold text-brand-navy hover:underline">
              배차 화면 →
            </Link>
          </p>
        )}
      </Section>

      <div className="mt-auto pt-2.5">
        <DeliveryTimeline stops={d.stops_ ?? []} href={d.href} />
      </div>
    </div>
  );
}

/** 원형 진행: 끝남 하늘 · 못 함 빨강 · 남음 회색, 가운데 끝난 비율(%) */
function Ring({ done, failed, total, size = 68 }: { done: number; failed: number; total: number; size?: number }) {
  const R = 26;
  const C = 2 * Math.PI * R;
  const part = (n: number) => (total > 0 ? (n / total) * C : 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 68 68" role="img" aria-label={`${total}곳 중 끝남 ${done}, 못 함 ${failed}`} className="flex-none -rotate-90">
      <circle cx="34" cy="34" r={R} fill="none" stroke="#e1e7f0" strokeWidth="7" />
      {done > 0 && <circle cx="34" cy="34" r={R} fill="none" stroke="var(--color-brand-sky)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${part(done)} ${C}`} />}
      {failed > 0 && (
        <circle cx="34" cy="34" r={R} fill="none" stroke="#e0453b" strokeWidth="7" strokeDasharray={`${part(failed)} ${C}`} strokeDashoffset={-part(done)} />
      )}
      <text x="34" y="34" transform="rotate(90 34 34)" textAnchor="middle" dominantBaseline="central" className="fill-ink text-[14px] font-extrabold">
        {pct}%
      </text>
    </svg>
  );
}

/** 요약 아래 작은 상태 표시 */
function Chip({ tone, children }: { tone: "neutral" | "good" | "warn" | "bad" | "sky"; children: React.ReactNode }) {
  const cls = {
    neutral: "border-line bg-white text-muted",
    sky: "border-[#bfe0f0] bg-[#eef8fd] text-[#17739c]",
    good: "border-[#bfe3cc] bg-[#effaf3] text-[#1f8a4c]",
    warn: "border-[#f3d3a6] bg-[#fff6e8] text-[#b86200]",
    bad: "border-[#f1c4c0] bg-[#fdf1f0] text-[#d0352b]",
  }[tone];
  return <span className={`inline-flex h-6 items-center rounded-full border px-2 text-[11.5px] font-bold whitespace-nowrap ${cls}`}>{children}</span>;
}

/** 상태 표시(배송 중 하늘 · 배송 끝 초록 · 출발 전 회색 · 미전달 주황) */
const STATUS: Record<DeliveryTrip["status"], { label: string; tone: "neutral" | "good" | "warn" | "bad" | "sky" }> = {
  ready: { label: "출발 전", tone: "neutral" },
  driving: { label: "배송 중", tone: "sky" },
  finished: { label: "배송 끝", tone: "good" },
};

/**
 * 기사 한 명의 회전(2026-12-09 두 줄로 줄임): 왼쪽 둥근 이름표,
 * 위 줄 = 기사 · 차 · 다음 배송(옅게) · 오른쪽 상태 표시, 아래 줄 = 진행 막대(끝남 하늘 · 못 함 빨강) · 끝난 곳/전체 · 못 한 곳.
 */
function TripRow({ t, href }: { t: DeliveryTrip; href: string }) {
  const st = t.sent ? STATUS[t.status] : { label: "미전달", tone: "warn" as const };
  const next = t.next ? `${t.status === "ready" ? "첫 배송" : "다음"} ${t.next.time} ${t.next.place}` : "배송 모두 마침";
  const pct = (n: number) => `${t.stops > 0 ? (n / t.stops) * 100 : 0}%`;
  const short = t.driver.replace(/^기사\s*/, "").slice(0, 2) || t.driver.slice(0, 1);
  return (
    <li>
      <Link
        href={href}
        title={`${t.driver} · ${t.vehicle} · ${t.trip}회전 · ${next}`}
        className="group flex items-center gap-2.5 rounded-xl border border-line-soft bg-white px-2.5 py-1 transition-colors hover:border-[#cfd8e6] hover:bg-[#f8fafd]"
      >
        <span className="flex size-7 flex-none items-center justify-center rounded-full bg-[#eef3fa] text-[12px] font-extrabold text-brand-navy" aria-hidden="true">
          {short}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="flex-none text-[13px] font-bold text-ink group-hover:text-brand-navy">{t.driver}</span>
            <span className="min-w-0 truncate text-[11px] text-faint tabular-nums">
              {t.vehicle} · {next}
            </span>
            <span className="ml-auto flex-none">
              <Chip tone={st.tone}>{st.label}</Chip>
            </span>
          </span>
          <span className="mt-1 flex items-center gap-2">
            <span className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-[#e6ebf3]" aria-hidden="true">
              <span className="bg-brand-sky" style={{ width: pct(t.done) }} />
              <span className="bg-[#e0453b]" style={{ width: pct(t.failed) }} />
            </span>
            <span className="flex-none text-[11px] font-bold text-muted tabular-nums">
              {t.done}/{t.stops}
              {t.failed > 0 && <span className={`ml-1 ${TONE.bad}`}>못 함 {t.failed}</span>}
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}
