// 오늘 배차 카드에서 오늘 배차가 없을 때의 두 모습(2026-12-10 담당자 요청: 배차 상황마다 보여 줄 내용이 달라야 한다).
// 오늘 배차가 있을 때(delivery-tiles.tsx · delivery-drivers.tsx)와 같은 부품 · 색으로 맞춘다(2026-12-10 다시 디자인):
//   위 요약 칸 = 같은 하늘 그라데이션 세 칸 [원형] | [큰 숫자] | [점 · 이름 · 값],
//   아래 = '기사별 진행'과 같은 작은 제목 + 테두리 있는 줄(둥근 표시 · 굵은 이름 · 남색 작은 표시 · 상태 알약).
//   UpcomingDeliveries: 오늘은 없고 이후 예정이 있을 때 → 요약 [며칠 뒤 원형] | [다음 배차 날짜] | [운행 · 배송지 · 미전달], 아래 그 뒤 예정 날짜
//   NoDelivery: 오늘도 이후도 없을 때(또는 이후 일정을 아직 모를 때) → 점선 칸 가운데 트럭 그림 · 안내 · 버튼(처음 모습, 담당자 요청으로 되돌림)
// 예정 값(upcoming)은 배차 public.ts 에 아직 없어 예시 화면에서만 보인다(배차 담당에게 요청, home.md).

import Link from "next/link";
import { daysAheadLabel, daysBetween } from "../_lib/format";
import { formatDate, formatDateWeekday } from "@/lib/shared/date-format";
import type { DeliveryUpcoming } from "../_lib/preview";
import { GoButton } from "./card";
import { DELIVERY_COLOR as C, DELIVERY_TAG as TAG } from "./delivery-colors";

/** 오늘 배차 요약 칸과 같은 바탕 */
const SUMMARY = "grid grid-cols-3 items-center rounded-card bg-gradient-to-br from-[#f5f9fe] to-[#eef3fa] py-3";
const WEEK = "일월화수목금토";

/** 원형 자리(오늘 배차의 진행 원과 같은 크기 · 선): 선은 옅은 회청색만, 가운데 글자 */
function EmptyRing({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <span className="relative grid size-[72px] flex-none place-items-center" role="img" aria-label={label}>
      <svg width="72" height="72" viewBox="0 0 68 68" className="absolute inset-0" aria-hidden="true">
        <circle cx="34" cy="34" r="28" fill="none" stroke={C.track} strokeWidth="5" />
      </svg>
      <span className="relative text-center text-body leading-tight font-bold tracking-[-0.03em] text-brand-navy">{children}</span>
    </span>
  );
}

/** 점 · 이름 | 값 (오늘 배차 요약 오른쪽 칸과 같은 모양) */
function Line({ dot, label, value, valueClass = "text-ink" }: { dot: string; label: string; value: string; valueClass?: string }) {
  return (
    <>
      <dt className="flex items-center gap-1.5 font-semibold text-muted">
        <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />
        {label}
      </dt>
      <dd className={`text-right font-bold tabular-nums ${valueClass}`}>{value}</dd>
    </>
  );
}

/** 상태 알약(기사별 진행의 표시와 같은 모양) */
function Pill({ label, cls }: { label: string; cls: string }) {
  return <span className={`inline-flex h-5 flex-none items-center rounded-full px-1.5 text-tag font-bold whitespace-nowrap ${cls}`}>{label}</span>;
}

const ahead = (today: string, date: string) => {
  const d = daysBetween(today, date);
  return d <= 2 ? daysAheadLabel(today, date) : `D-${d}`;
};

/** 오늘은 없지만 이후 예정된 배차가 있을 때 */
export function UpcomingDeliveries({ today, upcoming, href }: { today: string; upcoming: DeliveryUpcoming[]; href: string }) {
  const [next, ...rest] = upcoming;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 요약: [며칠 뒤] | [다음 배차 날짜] | [운행 · 배송지 · 미전달] */}
      <div className={SUMMARY}>
        <div className="flex justify-center">
          <EmptyRing label={`다음 배차 ${daysAheadLabel(today, next.date)}`}>{ahead(today, next.date)}</EmptyRing>
        </div>
        <Link href={href} className="group flex flex-col items-center justify-center self-stretch border-x border-[#dde4ef] px-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-sky">
          <span className="text-sub font-semibold text-muted">다음 배차</span>
          <span className="mt-1 leading-none font-bold tracking-[-0.03em] text-brand-navy tabular-nums group-hover:opacity-80">
            <span className="text-num whitespace-nowrap">{formatDate(next.date)}</span>
            <span className="ml-1 text-body font-bold text-faint">({WEEK[new Date(`${next.date}T00:00:00Z`).getUTCDay()]})</span>
          </span>
          <span className="mt-1.5 text-tag text-faint">오늘은 배차 없음</span>
        </Link>
        <dl className="grid grid-cols-[auto_auto] items-center justify-center gap-x-3.5 gap-y-0.5 text-sub">
          <Line dot="#9aa6bb" label="운행" value={`${next.routes}회`} />
          <Line dot={C.done} label="배송지" value={`${next.stops}곳`} />
          <Line dot="#f0a43a" label="미전달" value={`${next.unsent}회`} valueClass={next.unsent > 0 ? "text-[#a86200]" : "text-faint"} />
        </dl>
      </div>

      {/* 그 뒤 예정(다음 배차는 위 칸에만, 같은 값을 두 번 보이지 않게). '기사별 진행'과 같은 제목 · 줄 모양 */}
      <div className="mt-3 flex min-h-0 flex-col border-t border-line-soft pt-3">
        <p className="mb-1.5 flex items-center justify-between text-sub font-semibold text-faint">
          그 뒤 예정
          <span className="font-normal tabular-nums">{rest.length}일</span>
        </p>
        {rest.length === 0 ? (
          <p className="rounded-card bg-[#f6f8fb] px-3 py-2.5 text-sub text-muted">그 뒤로 예정된 배차는 없습니다.</p>
        ) : (
          <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto [scrollbar-width:thin]">
            {rest.map((u) => (
              <li key={u.date}>
                <Link
                  href={href}
                  className="group flex items-center gap-2.5 rounded-card border border-line-soft bg-white px-2.5 py-2 transition-colors hover:border-[#cfd8e6] hover:bg-[#f8fafd] focus-visible:outline-2 focus-visible:outline-brand-sky"
                >
                  <span className="flex size-8 flex-none items-center justify-center rounded-full bg-[#eef3fa] text-body font-bold text-brand-navy tabular-nums" aria-hidden="true">
                    {Number(u.date.slice(8, 10))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="flex-none text-body font-bold text-ink tabular-nums group-hover:text-brand-navy">{formatDateWeekday(u.date)}</span>
                      <span className="rounded bg-[#eef1f8] px-1 text-tag font-bold text-brand-navy">{ahead(today, u.date)}</span>
                      <span className="ml-auto">
                        <Pill label={u.unsent > 0 ? `미전달 ${u.unsent}` : "모두 전달"} cls={u.unsent > 0 ? TAG.unsent : TAG.done} />
                      </span>
                    </span>
                    <span className="mt-0.5 block text-sub text-faint tabular-nums">
                      {u.routes}회 운행 · {u.stops}곳
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-auto flex justify-end pt-3">
        <GoButton href={href}>배차 화면 열기</GoButton>
      </div>
    </div>
  );
}

function TruckIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" fill="white" />
      <circle cx="7" cy="18" r="2" fill="white" />
    </svg>
  );
}

/**
 * 오늘도 이후도 배차가 없을 때(2026-12-10 담당자 요청: 처음 모습으로 되돌림 — 점선 칸 가운데 트럭 그림 · 안내 · 버튼).
 * known=false 면 이후 일정을 아직 모르는 것(배차 public.ts 에 예정 값이 없음)이라 '예정된 배차가 없다'고 말하지 않고 오늘 없음만 알린다.
 */
export function NoDelivery({ href, known }: { href: string; known: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line px-6 py-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f1f4f9] text-[#9aa4ba]">
        <TruckIcon />
      </span>
      <div>
        <p className="text-body font-bold text-ink">{known ? "예정된 배차가 없습니다" : "오늘은 배차가 없습니다"}</p>
        <p className="mt-1 text-sub leading-relaxed break-keep text-faint">
          {known ? "접수한 건을 배차하면 이곳에서 오늘 배송 진행을 볼 수 있습니다." : "이후 예정된 배차는 배차 화면에서 확인할 수 있습니다."}
        </p>
      </div>
      <GoButton href={href}>{known ? "배차하러 가기" : "배차 화면 열기"}</GoButton>
    </div>
  );
}
