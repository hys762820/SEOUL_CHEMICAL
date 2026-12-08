// 오늘 배차 카드(넓은 화면 오른쪽 세로 칸). 2026-12-06 홈 전체 다시 디자인: 다른 카드와 같은 구조(요약 한 줄 → 작은 제목 + 목록).
//   요약: '배송 완료' + 오른쪽 큰 'N / 전체곳', 설명 '오늘 N회전 · 실패 N곳 · 미전달 N회전 ›', 아래 진행 막대(끝남 하늘 · 못 함 빨강 · 남음 회색)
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
import { Card, LEAD, LoadFailed, Metric, ROW, ROW_TITLE, Section, TONE } from "./card";
import { DeliveryTimeline } from "./delivery-timeline";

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
        <p className={`mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-semibold ${TONE.warn}`}>
          오늘은 아직 배차가 없어 예시(가명)로 보여 드립니다.
          <Link href="/quote/delivery" className="ml-auto font-bold underline-offset-2 hover:underline">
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
  const pending = (d.stops_ ?? []).filter((s) => s.status === "pending");
  const pct = (n: number) => `${d.stops > 0 ? (n / d.stops) * 100 : 0}%`;
  return (
    <div className="flex flex-1 flex-col">
      {/* 요약 */}
      <Metric
        label="배송 완료"
        value={d.done}
        unit={`/ ${d.stops}곳`}
        detail={
          <>
            {/* 배차 화면의 말에 맞춰 '노선' 대신 '회전'(2026-12-06 배차 담당 요청) */}
            오늘 {d.routes}회전 · <span className={d.failed > 0 ? `font-semibold ${TONE.bad}` : ""}>실패 {d.failed}곳</span>
            {" · "}
            {d.unsent > 0 ? (
              <Link href={d.href} className={`font-semibold ${TONE.warn} hover:underline`}>
                기사님께 미전달 {d.unsent}회전 ›
              </Link>
            ) : (
              <span className={TONE.good}>모두 전달함</span>
            )}
          </>
        }
      />
      <div className="mt-3 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-[#e9edf4]" role="img" aria-label={`${d.stops}곳 중 끝남 ${d.done}, 못 함 ${d.failed}`}>
        <span className="bg-brand-sky" style={{ width: pct(d.done) }} />
        {d.failed > 0 && <span className="bg-[#e0453b]" style={{ width: pct(d.failed) }} />}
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
              <ul className="divide-y divide-line-soft">
                {pending.slice(0, 3).map((s) => (
                  <li key={`${s.time}-${s.place}`}>
                    <Link href={d.href} className={ROW}>
                      <span className={`${LEAD} text-brand-navy`}>{s.time}</span>
                      <span className={ROW_TITLE}>{s.place}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </>
      ) : (
        // 기사별 값이 아직 없으면(실제 화면) 오늘 현황 목록
        <Section title="오늘 현황">
          <ul className="divide-y divide-line-soft">
            {[
              { label: "오늘 배송", value: `${d.routes}회전` },
              { label: "배송 예정", value: `${d.stops}곳` },
              { label: "배송 완료", value: `${d.done}곳` },
              { label: "배송 실패", value: `${d.failed}곳`, tone: d.failed > 0 ? TONE.bad : "" },
              { label: "기사님께 미전달", value: `${d.unsent}회전`, tone: d.unsent > 0 ? TONE.warn : "" },
            ].map((r) => (
              <li key={r.label} className={ROW}>
                <span className={`${ROW_TITLE} font-medium`}>{r.label}</span>
                <span className={`flex-none text-[13.5px] font-bold tabular-nums ${r.tone || "text-ink"}`}>{r.value}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11.5px] text-faint">기사별 진행(회전 · 다음 배송)은 배차 값이 연결되면 여기에 보입니다. 모양은 [예시 화면]에서 볼 수 있습니다.</p>
        </Section>
      )}

      <div className="mt-auto pt-3">
        <DeliveryTimeline stops={d.stops_ ?? []} href={d.href} />
      </div>
    </div>
  );
}

/** 상태 글자 */
const STATUS: Record<DeliveryTrip["status"], { label: string; tone: string }> = {
  ready: { label: "출발 전", tone: "text-faint" },
  driving: { label: "배송 중", tone: TONE.accent },
  finished: { label: "배송 끝", tone: TONE.good },
};

/** 기사 한 명의 회전: 기사 · 진행 막대 · 끝난 곳/전체, 아래 차 · 회전 · 다음 배송, 오른쪽 상태 */
function TripRow({ t, href }: { t: DeliveryTrip; href: string }) {
  const st = t.sent ? STATUS[t.status] : { label: "미전달", tone: TONE.warn };
  const cells = Array.from({ length: t.stops }, (_, i) => (i < t.done ? "done" : i < t.done + t.failed ? "failed" : "pending"));
  const next = t.next ? `${t.status === "ready" ? "첫 배송" : "다음"} ${t.next.time} ${t.next.place}` : "배송을 모두 마침";
  return (
    <li>
      <Link href={href} className={ROW}>
        <span className={`${LEAD} truncate text-ink`}>{t.driver}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            {/* 곳마다 한 칸: 끝남 하늘 · 못 함 빨강 · 남음 회색 */}
            <span className="flex h-1.5 flex-1 gap-[2px]" aria-hidden="true">
              {cells.map((c, i) => (
                <span key={i} className={`flex-1 rounded-full ${c === "done" ? "bg-brand-sky" : c === "failed" ? "bg-[#e0453b]" : "bg-[#e4eaf3]"}`} />
              ))}
            </span>
            <span className="flex-none text-[12px] font-semibold text-muted tabular-nums">
              {t.done}/{t.stops}
            </span>
          </span>
          <span className="mt-1 block truncate text-[12px] text-faint tabular-nums">
            {t.vehicle} · {t.trip}회전 · {next}
            {t.failed > 0 && <span className={`font-semibold ${TONE.bad}`}> · 못 한 곳 {t.failed}</span>}
          </span>
        </span>
        <span className={`w-12 flex-none text-right text-[12px] font-bold ${st.tone}`}>{st.label}</span>
      </Link>
    </li>
  );
}
