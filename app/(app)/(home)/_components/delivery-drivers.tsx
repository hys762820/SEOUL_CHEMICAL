"use client";

// 오늘 배차 카드의 '기사별 진행'. 2026-12-09 담당자 요청: 기사 줄을 누르면 배차 화면으로 넘어가지 않고,
// 환율처럼 팝업으로 그 기사의 오늘 일정을 간단히 보여 준다(기사 · 차 · 회전 · 상태, 진행, 곳마다 시각 · 곳 · 상태, [배차 화면 열기] 버튼).
// 카드에 남는 높이는 배송 시간대 칸과 기사 줄(최대 78px)이 나눠 가진다(2026-12-09: 마지막 기사 아래 공백이 크지 않게).
// 곳 목록은 예시 값(stops_)의 '맡은 기사'로 고른다. 실제 값에 곳 목록이 없으면 진행 숫자만.

import { useEffect, useRef, useState } from "react";
import type { DeliveryStop, DeliveryTrip } from "../_lib/preview";
import { GoButton } from "./card";
import { DELIVERY_COLOR as C, DELIVERY_TAG as TAG } from "./delivery-colors";

const TRIP_TAG = {
  finished: { label: "배송완료", cls: TAG.done },
  driving: { label: "배송중", cls: TAG.driving },
  ready: { label: "출발 전", cls: TAG.pending },
} as const;

const tripTag = (t: DeliveryTrip) => (t.sent ? TRIP_TAG[t.status] : { label: "미전달", cls: TAG.unsent });
const initials = (name: string) => name.replace(/^기사\s*/, "").slice(0, 2) || name.slice(0, 1);

function Tag({ tag }: { tag: { label: string; cls: string } }) {
  return <span className={`inline-flex h-5 flex-none items-center rounded-full px-1.5 text-[10.5px] font-bold whitespace-nowrap ${tag.cls}`}>{tag.label}</span>;
}

/** 진행 막대(완료 남색 · 실패 분홍 · 남음 옅은 회청색) */
function Bar({ t, className = "" }: { t: DeliveryTrip; className?: string }) {
  const pct = (n: number) => `${t.stops > 0 ? (n / t.stops) * 100 : 0}%`;
  return (
    <span className={`flex flex-1 gap-px overflow-hidden rounded-full ${className}`} style={{ background: C.track }} aria-hidden="true">
      <span className="rounded-full" style={{ width: pct(t.done), background: C.done }} />
      <span className="rounded-full" style={{ width: pct(t.failed), background: C.failed }} />
    </span>
  );
}

export function DriverList({ trips, stops, href }: { trips: DeliveryTrip[]; stops?: DeliveryStop[]; href: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : trips[open];
  return (
    <>
      <ul className="flex h-full flex-col gap-2">
        {trips.map((t, i) => (
          <li key={`${t.driver}-${t.trip}`} className="flex max-h-[78px] min-h-[52px] flex-1">
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-haspopup="dialog"
              className="group flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-line-soft bg-white px-2.5 py-2 text-left transition-colors hover:border-[#cfd8e6] hover:bg-[#f8fafd] focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              <span className="flex size-8 flex-none items-center justify-center rounded-full bg-[#eef3fa] text-[12.5px] font-extrabold text-brand-navy" aria-hidden="true">
                {initials(t.driver)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="flex-none text-[13.5px] font-bold text-ink group-hover:text-brand-navy">{t.driver}</span>
                  <span className="min-w-0 truncate text-[12px] text-muted tabular-nums">
                    {/* 톤수는 잘 보이게 작은 남색 표시로(2026-12-09 담당자 요청) */}
                    <span className="rounded bg-[#eef1f8] px-1 text-[11px] font-bold text-brand-navy">{t.vehicle}</span>
                    <span className="text-faint"> {t.trip}회전</span>
                    {t.next && (
                      <>
                        <span className="text-faint"> · </span>
                        {t.status === "ready" ? "첫 배송" : "다음"} <b className="font-bold text-ink">{t.next.time}</b> {t.next.place}
                      </>
                    )}
                  </span>
                  <span className="ml-auto">
                    <Tag tag={tripTag(t)} />
                  </span>
                </span>
                <span className="mt-1 flex items-center gap-2.5">
                  <Bar t={t} className="h-1" />
                  <span className="flex-none text-[12px] font-bold text-ink tabular-nums">
                    {t.done}
                    <span className="font-semibold text-faint">/{t.stops}</span>
                  </span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {current && <DriverDialog t={current} stops={stops?.filter((s) => s.driver === current.driver)} href={href} onClose={() => setOpen(null)} />}
    </>
  );
}

const STOP_TAG = {
  done: { label: "배송완료", cls: TAG.done },
  failed: { label: "배송실패", cls: TAG.failed },
  driving: { label: "배송중", cls: TAG.driving },
  pending: { label: "배송 전", cls: TAG.pending },
} as const;

/** 기사 한 명의 오늘 일정(팝업) */
function DriverDialog({ t, stops, href, onClose }: { t: DeliveryTrip; stops?: DeliveryStop[]; href: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const remain = t.stops - t.done - t.failed;
  const nextIdx = stops ? stops.findIndex((s) => s.status === "pending") : -1;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-labelledby="driver-dialog-title"
      className="m-auto w-[min(460px,calc(100vw-24px))] rounded-2xl border border-line bg-white p-0 text-ink shadow-[0_24px_64px_-16px_rgba(16,24,64,0.35)] backdrop:bg-[#1b2140]/30 backdrop:backdrop-blur-[2px]"
    >
      <div className="px-6 pt-5 pb-6 max-[560px]:px-4">
        {/* 머리: 이름표 · 기사 · 차 · 회전 · 상태 · 닫기 */}
        <div className="flex items-center gap-3">
          <span className="flex size-11 flex-none items-center justify-center rounded-full bg-[#eef3fa] text-[15px] font-extrabold text-brand-navy" aria-hidden="true">
            {initials(t.driver)}
          </span>
          <div className="min-w-0">
            <h2 id="driver-dialog-title" className="flex items-center gap-2 text-[18px] leading-tight font-bold tracking-[-0.02em]">
              {t.driver}
              <Tag tag={tripTag(t)} />
            </h2>
            <p className="mt-1 text-[12px] text-faint">
              {/* 톤수 표시 · n회전 · 경로 전달 여부(2026-12-09 담당자 요청: '기사님께 보냄' 대신 더 분명한 말) */}
              <span className="rounded bg-[#eef1f8] px-1.5 text-[11.5px] font-bold text-brand-navy">{t.vehicle}</span> {t.trip}회전 ·{" "}
              {t.sent ? <span className="font-semibold text-[#4c8a1c]">경로 전달 완료</span> : <span className="font-semibold text-[#a86200]">경로 미전달</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="닫기"
            className="ml-auto grid size-9 flex-none cursor-pointer place-items-center rounded-lg text-faint transition-colors hover:bg-[#f1f4f9] hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {/* 진행: 막대 + 완료 · 실패 · 남음 */}
        <div className="mt-5 rounded-xl bg-[#f5f8fc] px-4 py-3.5">
          <div className="flex items-baseline justify-between">
            <span className="text-[12.5px] font-semibold text-muted">오늘 진행</span>
            <span className="text-[22px] leading-none font-extrabold tracking-[-0.03em] text-brand-navy tabular-nums">
              {t.done}
              <span className="ml-0.5 text-[13px] font-bold text-faint">/ {t.stops}</span>
            </span>
          </div>
          <Bar t={t} className="mt-2.5 h-1.5 w-full" />
          <dl className="mt-3 grid grid-cols-3 text-center text-[11.5px]">
            {[
              ["완료", t.done, C.done],
              ["실패", t.failed, C.failed],
              ["남음", remain, C.pending],
            ].map(([label, n, color]) => (
              <div key={label as string}>
                <dt className="flex items-center justify-center gap-1 text-faint">
                  <span className="size-1.5 rounded-full" style={{ background: color as string }} aria-hidden />
                  {label}
                </dt>
                <dd className="mt-0.5 text-[15px] font-extrabold text-ink tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* 곳마다 시각 · 곳 · 상태(세로 선으로 이은 일정) */}
        <p className="mt-5 text-[13px] font-bold text-muted">오늘 일정</p>
        {stops && stops.length > 0 ? (
          <ol className="mt-2 max-h-[min(260px,40vh)] overflow-y-auto">
            {stops.map((s, i) => {
              const isNext = i === nextIdx;
              const tag = s.status === "pending" && isNext && t.status === "driving" ? STOP_TAG.driving : STOP_TAG[s.status];
              const dot = s.status === "done" ? C.done : s.status === "failed" ? C.failed : isNext ? C.driving : C.pending;
              return (
                <li key={`${s.time}-${s.place}`} className="relative flex items-center gap-3 py-2 pl-5">
                  {/* 세로 선 · 점 */}
                  {i < stops.length - 1 && <span className="absolute top-1/2 left-[5px] h-full w-px bg-[#e3e8f0]" aria-hidden="true" />}
                  <span className="absolute top-1/2 left-0 size-[11px] -translate-y-1/2 rounded-full ring-2 ring-white" style={{ background: dot }} aria-hidden="true" />
                  <span className="w-[44px] flex-none text-[13px] font-bold text-brand-navy tabular-nums">{s.time}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{s.place}</span>
                  {isNext && <span className="flex-none text-[11px] font-bold text-[#4c8a1c]">다음</span>}
                  <Tag tag={tag} />
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-2 rounded-xl bg-[#f6f8fb] px-4 py-3 text-[13px] text-muted">곳별 일정은 배차 화면에서 볼 수 있습니다.</p>
        )}

        <div className="mt-4 flex justify-end border-t border-line-soft pt-3">
          <GoButton href={href}>배차 화면 열기</GoButton>
        </div>
      </div>
    </dialog>
  );
}
