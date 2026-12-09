"use client";

// 오늘 배차 요약 칸(하늘 바탕). 2026-12-09 담당자 요청: 같은 값(예정 · 완료 · 실패 · 미전달)이 요약과 네 칸에 두 번 나오지 않게 한 곳에만.
//   [원형 진행] | [배송 완료 N / 전체] | [오늘 회전 · 배송실패 · 미전달] 세 칸. 숫자를 누르면 그 내용이 팝업으로 바로 보인다.
//   - 배송 완료 N / 전체: 오늘 배송할 곳 전체(시각 · 곳 · 기사 · 상태)
//   - 오늘 회전: 기사 회전 목록(기사 · 차 · 회전 · 상태)
//   - 배송실패: 실패한 곳
//   - 미전달: 기사님께 아직 안 보낸 회전
//   곳별 · 기사별 값이 아직 없으면(실제 화면, 배차 public.ts 에 목록이 없음) 건수와 '배차 화면에서 보기'만.
// 상태 문구 · 색: 배송완료(남색) · 배송중(연두, 지금 배송 중인 기사의 남은 곳) · 배송실패(분홍) · 배송 전(회색). Esc · 바깥 · 닫기로 닫는다.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { DeliveryStop, DeliveryTrip } from "../_lib/preview";
import { DELIVERY_COLOR as C, DELIVERY_TAG as TAG } from "./delivery-colors";

type Key = "all" | "routes" | "failed" | "unsent";

const TITLE: Record<Key, string> = { all: "오늘 배송", routes: "오늘 회전", failed: "배송실패", unsent: "미전달" };
const UNIT: Record<Key, string> = { all: "", routes: "회전", failed: "", unsent: "회전" };

const STOP_TAG = {
  done: { label: "배송완료", cls: TAG.done },
  failed: { label: "배송실패", cls: TAG.failed },
  driving: { label: "배송중", cls: TAG.driving },
  pending: { label: "배송 전", cls: TAG.pending },
} as const;
const TRIP_TAG = {
  finished: { label: "배송완료", cls: TAG.done },
  driving: { label: "배송중", cls: TAG.driving },
  ready: { label: "출발 전", cls: TAG.pending },
} as const;

/** 곳의 표시 상태: 남은 곳이라도 맡은 기사가 지금 배송 중이면 '배송중' */
function stopTag(s: DeliveryStop, driving: Set<string>) {
  if (s.status === "pending" && s.driver && driving.has(s.driver)) return STOP_TAG.driving;
  return STOP_TAG[s.status];
}

export function DeliverySummary({
  done,
  failed,
  total,
  routes,
  unsent,
  stops,
  trips,
  href,
}: {
  done: number;
  failed: number;
  total: number;
  routes: number;
  unsent: number;
  stops?: DeliveryStop[];
  trips?: DeliveryTrip[];
  href: string;
}) {
  const [open, setOpen] = useState<Key | null>(null);
  const count: Record<Key, number> = { all: total, routes, failed, unsent };
  return (
    <>
      <div className="grid max-h-[128px] flex-1 grid-cols-3 items-center rounded-2xl bg-gradient-to-br from-[#f5f9fe] to-[#eef3fa] py-2.5">
        <div className="flex justify-center">
          <Ring done={done} failed={failed} total={total} />
        </div>
        <button
          type="button"
          onClick={() => setOpen("all")}
          aria-haspopup="dialog"
          className="group flex cursor-pointer flex-col items-center justify-center self-stretch border-x border-[#dde4ef] px-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
        >
          <span className="text-[12px] font-semibold text-muted">배송 완료</span>
          <span className="mt-1 leading-none font-extrabold tracking-[-0.03em] text-brand-navy tabular-nums group-hover:opacity-80">
            <span className="text-[30px]">{done}</span>
            <span className="ml-1 text-[14px] font-bold text-faint">/ {total}</span>
          </span>
        </button>
        <dl className="grid grid-cols-[auto_auto] items-center justify-center gap-x-3.5 gap-y-0.5 text-[11.5px]">
          <Line dot="#9aa6bb" label="오늘 회전" value={`${routes}회전`} onClick={() => setOpen("routes")} />
          <Line dot={C.failed} label="배송실패" value={`${failed}`} valueClass={failed > 0 ? "text-[#c2346a]" : "text-faint"} onClick={() => setOpen("failed")} />
          <Line dot="#f0a43a" label="미전달" value={`${unsent}회전`} valueClass={unsent > 0 ? "text-[#a86200]" : "text-faint"} onClick={() => setOpen("unsent")} />
        </dl>
      </div>
      {open && <ListDialog k={open} count={count[open]} stops={stops} trips={trips} href={href} onClose={() => setOpen(null)} />}
    </>
  );
}

/** 상태 한 줄(누르면 팝업): 점 · 이름 | 값 */
function Line({ dot, label, value, valueClass = "text-ink", onClick }: { dot: string; label: string; value: string; valueClass?: string; onClick: () => void }) {
  return (
    <>
      <dt>
        <button type="button" onClick={onClick} aria-haspopup="dialog" className="flex cursor-pointer items-center gap-1.5 font-semibold text-muted hover:text-brand-navy">
          <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />
          {label}
        </button>
      </dt>
      <dd className={`text-right font-extrabold tabular-nums ${valueClass}`}>{value}</dd>
    </>
  );
}

/** 원형 진행: 완료(남색) · 실패(분홍) · 남음(옅은 회청색), 가운데 완료 비율. 가는 선 */
function Ring({ done, failed, total, size = 76 }: { done: number; failed: number; total: number; size?: number }) {
  const R = 28;
  const W = 4.4;
  const CIRC = 2 * Math.PI * R;
  const part = (n: number) => (total > 0 ? (n / total) * CIRC : 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <svg width={size} height={size} viewBox="0 0 68 68" role="img" aria-label={`${total}곳 중 완료 ${done}, 실패 ${failed}`} className="flex-none -rotate-90">
      <circle cx="34" cy="34" r={R} fill="none" stroke={C.track} strokeWidth={W} />
      {done > 0 && <circle cx="34" cy="34" r={R} fill="none" stroke={C.done} strokeWidth={W} strokeLinecap="round" strokeDasharray={`${part(done)} ${CIRC}`} />}
      {failed > 0 && (
        <circle cx="34" cy="34" r={R} fill="none" stroke={C.failed} strokeWidth={W} strokeLinecap="round" strokeDasharray={`${Math.max(part(failed) - 2, 0.1)} ${CIRC}`} strokeDashoffset={-(part(done) + 1)} />
      )}
      <text x="34" y="34" transform="rotate(90 34 34)" textAnchor="middle" dominantBaseline="central" className="fill-brand-navy text-[15px] font-extrabold tracking-[-0.03em]">
        {pct}%
      </text>
    </svg>
  );
}

function ListDialog({ k, count, stops, trips, href, onClose }: { k: Key; count: number; stops?: DeliveryStop[]; trips?: DeliveryTrip[]; href: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const driving = new Set((trips ?? []).filter((t) => t.status === "driving").map((t) => t.driver));
  const tripList = k === "routes" ? trips : k === "unsent" ? trips?.filter((t) => !t.sent) : undefined;
  const stopList = k === "all" ? stops : k === "failed" ? stops?.filter((s) => s.status === "failed") : undefined;
  const list = k === "routes" || k === "unsent" ? tripList : stopList;

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-labelledby="delivery-list-title"
      className="m-auto w-[min(440px,calc(100vw-24px))] rounded-2xl border border-line bg-white p-0 text-ink shadow-[0_24px_64px_-16px_rgba(16,24,64,0.35)] backdrop:bg-[#1b2140]/30 backdrop:backdrop-blur-[2px]"
    >
      <div className="px-5 pt-4 pb-5">
        <div className="flex items-center gap-2">
          <h2 id="delivery-list-title" className="text-[16px] font-bold tracking-[-0.02em]">
            {TITLE[k]}
          </h2>
          <span className="text-[16px] font-extrabold text-brand-navy tabular-nums">
            {count}
            {UNIT[k] && <span className="ml-0.5 text-[12px] font-semibold text-faint">{UNIT[k]}</span>}
          </span>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="닫기"
            className="ml-auto grid size-8 flex-none cursor-pointer place-items-center rounded-lg text-faint transition-colors hover:bg-[#f1f4f9] hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="mt-3 max-h-[min(360px,60vh)] overflow-y-auto">
          {list === undefined ? (
            <p className="rounded-xl bg-[#f6f8fb] px-4 py-4 text-[13px] text-muted">자세한 목록은 배차 화면에서 볼 수 있습니다.</p>
          ) : list.length === 0 ? (
            <p className="rounded-xl bg-[#f6f8fb] px-4 py-4 text-[13px] text-muted">해당하는 내용이 없습니다.</p>
          ) : k === "routes" || k === "unsent" ? (
            <ul className="divide-y divide-line-soft">
              {(list as DeliveryTrip[]).map((t) => {
                const tag = t.sent ? TRIP_TAG[t.status] : { label: "미전달", cls: TAG.unsent };
                return (
                  <li key={`${t.driver}-${t.trip}`} className="flex items-center gap-2.5 py-2.5">
                    <span className="flex size-8 flex-none items-center justify-center rounded-full bg-[#eef3fa] text-[12px] font-extrabold text-brand-navy" aria-hidden>
                      {t.driver.replace(/^기사\s*/, "").slice(0, 2)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-bold">{t.driver}</span>
                      <span className="block text-[11.5px] text-faint">
                        {t.vehicle} · {t.trip}회전 · {t.done}/{t.stops}
                        {t.next ? ` · ${t.status === "ready" ? "첫 배송" : "다음"} ${t.next.time}` : ""}
                      </span>
                    </span>
                    <span className={`flex-none rounded px-1.5 text-[11px] leading-[19px] font-bold ${tag.cls}`}>{tag.label}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className="divide-y divide-line-soft">
              {(list as DeliveryStop[]).map((s) => {
                const tag = stopTag(s, driving);
                return (
                  <li key={`${s.time}-${s.place}`} className="flex items-center gap-2.5 py-2">
                    <span className="w-[50px] flex-none rounded-md bg-[#eef4fb] py-0.5 text-center text-[12px] font-bold text-brand-navy tabular-nums">{s.time}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-bold">{s.place}</span>
                      {s.driver && <span className="block text-[11.5px] text-faint">{s.driver}</span>}
                    </span>
                    <span className={`flex-none rounded px-1.5 text-[11px] leading-[19px] font-bold ${tag.cls}`}>{tag.label}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mt-4 flex justify-end border-t border-line-soft pt-3">
          <Link href={href} className="text-[12.5px] font-bold text-brand-navy hover:underline focus-visible:outline-2 focus-visible:outline-brand-sky">
            배차 화면에서 보기 →
          </Link>
        </div>
      </div>
    </dialog>
  );
}
