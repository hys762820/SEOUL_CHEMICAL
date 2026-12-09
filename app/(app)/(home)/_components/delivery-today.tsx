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
import { Card, LoadFailed, TONE } from "./card";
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
          {/* 오늘 현황 네 칸(누르면 팝업): 2026-12-09 요약 칸 아래(위 칸)로 올려 아래 '기사별 진행'에 자리를 더 준다 */}
          {d?.planned && (
            <div className="mt-2.5">
              {/* '오늘 현황' · '눌러서 보기' 글자는 뺐다(2026-12-09 담당자 요청) */}
              <DeliveryTiles
                counts={{ planned: d.stops, done: d.done, failed: d.failed, unsent: d.unsent }}
                stops={d.stops_}
                trips={d.trips_}
                href={d.href}
              />
              {/* 배송 시간대도 위 칸으로(2026-12-09: 아래 '기사별 진행'이 다 보이게) */}
              <div className="mt-2.5 border-t border-line-soft pt-2">
                <DeliveryTimeline stops={d.stops_ ?? []} href={d.href} />
              </div>
            </div>
          )}
        </>
      }
    >
      {d?.planned && <DeliveryBody d={d} />}
    </Card>
  );
}

/** 진행 색(원형 · 막대 · 시간대 공통): 2026-12-09 담당자 요청으로 대시보드 색에 맞춤. 완료 남색(brand-navy) · 실패 붉은색(TONE.bad 계열) · 남음 옅은 회청색 */
const DONE = "#1f2a61";
const FAILED = "#e0453b";
const TRACK = "#e6ebf3";

/** 요약(하늘 바탕): 원형 진행 + '배송 완료 N / 전체곳' + 상태 글자(점 · 세로선). 위 칸 높이를 채운다 */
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
  // 원형 · 완료 숫자 · 상태 목록을 가운데에 몰지 않고 세 칸으로 고르게 나눈다(2026-12-09 담당자 요청). '곳'은 뺐다
  return (
    <div className="grid flex-1 grid-cols-3 items-center rounded-2xl bg-gradient-to-br from-[#f5f8fd] to-[#eef2f9] py-2.5">
      <div className="flex justify-center">
        <Ring done={d.done} failed={d.failed} total={d.stops} size={86} />
      </div>
      <div className="flex flex-col items-center border-x border-[#dde4ef] px-2">
        <p className="text-[12.5px] font-semibold text-muted">배송 완료</p>
        <p className="mt-1.5 leading-none font-extrabold tracking-[-0.03em] text-brand-navy tabular-nums">
          <span className="text-[38px]">{d.done}</span>
          <span className="ml-1 text-[16px] font-bold text-faint">/ {d.stops}</span>
        </p>
      </div>
      {/* 상태: 점 · 이름 · 값의 짧은 목록 */}
      <div className="flex justify-center">
        <dl className="grid grid-cols-[auto_auto] items-center gap-x-4 gap-y-1.5 text-[12px]">
          <StatusLine dot="#9aa6bb" label="오늘 회전" value={`${d.routes}회전`} />
          {d.failed > 0 && <StatusLine dot={FAILED} label="배송실패" value={`${d.failed}`} tone={TONE.bad} />}
          {d.unsent > 0 ? (
            <StatusLine dot="#e8a33d" label="미전달" value={`${d.unsent}회전`} tone={TONE.warn} />
          ) : (
            <StatusLine dot="#3fb26b" label="기사 전달" value="모두" tone={TONE.good} />
          )}
        </dl>
      </div>
    </div>
  );
}

/** 요약 칸의 상태 한 줄: 점 · 이름 | 값 */
function StatusLine({ dot, label, value, tone = "text-ink" }: { dot: string; label: string; value: string; tone?: string }) {
  return (
    <>
      <dt className="flex items-center gap-1.5 font-semibold text-muted">
        <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />
        {label}
      </dt>
      <dd className={`text-right font-extrabold tabular-nums ${tone}`}>{value}</dd>
    </>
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

/** 원형 진행: 완료(남색) · 실패(붉은색) · 남음(옅은 회청색), 가운데 완료 비율. 가는 선 */
function Ring({ done, failed, total, size = 68 }: { done: number; failed: number; total: number; size?: number }) {
  const R = 28;
  const W = 3.6;
  const C = 2 * Math.PI * R;
  const part = (n: number) => (total > 0 ? (n / total) * C : 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 68 68" role="img" aria-label={`${total}곳 중 끝남 ${done}, 실패 ${failed}`} className="flex-none -rotate-90">
      <circle cx="34" cy="34" r={R} fill="none" stroke={TRACK} strokeWidth={W} />
      {done > 0 && <circle cx="34" cy="34" r={R} fill="none" stroke={DONE} strokeWidth={W} strokeLinecap="round" strokeDasharray={`${part(done)} ${C}`} />}
      {failed > 0 && (
        <circle cx="34" cy="34" r={R} fill="none" stroke={FAILED} strokeWidth={W} strokeLinecap="round" strokeDasharray={`${Math.max(part(failed) - 2, 0.1)} ${C}`} strokeDashoffset={-(part(done) + 1)} />
      )}
      <text x="34" y="34" transform="rotate(90 34 34)" textAnchor="middle" dominantBaseline="central" className="fill-brand-navy text-[15px] font-extrabold tracking-[-0.03em]">
        {pct}%
      </text>
    </svg>
  );
}

/** 작은 상태 표시 */
function Chip({ tone, children }: { tone: "neutral" | "done" | "lime" | "warn" | "bad"; children: React.ReactNode }) {
  const cls = {
    neutral: "border-line bg-white text-muted",
    done: "border-[#d5dcec] bg-[#eef1f8] text-brand-navy",
    lime: "border-[#cfe6a8] bg-[#f2f9e6] text-[#4d8a12]",
    warn: "border-[#f3d3a6] bg-[#fff6e8] text-[#b86200]",
    bad: "border-[#f1c4c0] bg-[#fdf1f0] text-[#d0352b]",
  }[tone];
  return <span className={`inline-flex h-[22px] items-center rounded-full border px-2 text-[11.5px] font-bold whitespace-nowrap ${cls}`}>{children}</span>;
}

/** 기사 상태(2026-12-09 담당자 요청 문구 · 색): 배송완료 파랑 · 배송중 연두 · 출발 전 회색 · 미전달 주황 */
const STATUS: Record<DeliveryTrip["status"], { label: string; tone: "neutral" | "done" | "lime" }> = {
  ready: { label: "출발 전", tone: "neutral" },
  driving: { label: "배송중", tone: "lime" },
  finished: { label: "배송완료", tone: "done" },
};

/**
 * 기사 한 명의 회전(2026-12-09 더 잘 보이게): 왼쪽 둥근 이름표,
 * 위 줄 = 기사(14px) · 차 · 다음 배송(시각 굵게) · 오른쪽 상태, 아래 줄 = 진행 막대(완료 남색 · 실패 붉은색) · 끝난 수/전체 · 실패.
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
              <span className="text-faint">{t.vehicle} · </span>
              {t.next ? (
                <>
                  {t.status === "ready" ? "첫 배송" : "다음"} <b className="font-bold text-ink">{t.next.time}</b> {t.next.place}
                </>
              ) : (
                "배송 모두 마침"
              )}
            </span>
            <span className="ml-auto flex-none">
              <Chip tone={st.tone}>{st.label}</Chip>
            </span>
          </span>
          <span className="mt-1.5 flex items-center gap-2.5">
            <span className="flex h-2 flex-1 gap-px overflow-hidden rounded-full" style={{ background: TRACK }} aria-hidden="true">
              <span className="rounded-full" style={{ width: pct(t.done), background: DONE }} />
              <span className="rounded-full" style={{ width: pct(t.failed), background: FAILED }} />
            </span>
            <span className="flex-none text-[12px] font-bold text-ink tabular-nums">
              {t.done}
              <span className="font-semibold text-faint">/{t.stops}</span>
              {t.failed > 0 && <span className={`ml-1.5 ${TONE.bad}`}>실패 {t.failed}</span>}
            </span>
          </span>
        </span>
      </Link>
    </li>
  );
}
