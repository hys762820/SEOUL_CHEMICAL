"use client";

// 오늘 배차 카드의 '오늘 현황' 네 칸(배송 예정 · 배송 완료 · 배송 실패 · 미전달).
// 2026-12-09 담당자 요청: 칸을 누르면 배차 화면으로 바로 넘어가지 않고, 그 칸에 해당하는 곳 · 회전을 팝업으로 바로 보여 준다.
//   - 예정 · 완료 · 실패: 곳 목록(시각 · 곳 · 기사 · 상태: 배송완료 · 배송실패 · 배송중 · 배송 전)
//   - 미전달: 기사님께 아직 안 보낸 회전(기사 · 차 · 회전)
//   곳별 · 기사별 값이 아직 없으면(실제 화면, 배차 public.ts 에 목록이 없음) 건수와 '배차 화면에서 보기'만.
// Esc · 바깥 · 닫기로 닫는다.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { DeliveryStop, DeliveryTrip } from "../_lib/preview";

type TileKey = "planned" | "done" | "failed" | "unsent";

const TILES: { key: TileKey; label: string; unit: string; dot: string; tone?: string }[] = [
  { key: "planned", label: "배송 예정", unit: "곳", dot: "bg-[#9aa6bb]" },
  { key: "done", label: "배송 완료", unit: "곳", dot: "bg-brand-sky" },
  { key: "failed", label: "배송 실패", unit: "곳", dot: "bg-[#e0453b]", tone: "text-[#d0352b]" },
  { key: "unsent", label: "미전달", unit: "회전", dot: "bg-[#e8a33d]", tone: "text-[#b86200]" },
];

// 2026-12-09 담당자 요청 문구 · 색: 배송완료(파랑) · 배송실패(붉은색, 진짜 실패한 곳) · 배송중(연두, 지금 배송 중인 기사의 남은 곳) · 배송 전(회색)
const STOP_TAG = {
  done: { label: "배송완료", cls: "bg-[#eef5fe] text-[#2659b4]" },
  failed: { label: "배송실패", cls: "bg-[#fdecea] text-[#c0362c]" },
  driving: { label: "배송중", cls: "bg-[#f2f9e6] text-[#4d8a12]" },
  pending: { label: "배송 전", cls: "bg-[#f1f3f7] text-muted" },
} as const;

/** 곳의 표시 상태: 남은 곳이라도 맡은 기사가 지금 배송 중이면 '배송중' */
function stopTag(s: DeliveryStop, driving: Set<string>) {
  if (s.status === "pending" && s.driver && driving.has(s.driver)) return STOP_TAG.driving;
  return STOP_TAG[s.status];
}

export function DeliveryTiles({
  counts,
  stops,
  trips,
  href,
}: {
  counts: Record<TileKey, number>;
  stops?: DeliveryStop[];
  trips?: DeliveryTrip[];
  href: string;
}) {
  const [open, setOpen] = useState<TileKey | null>(null);
  const tile = TILES.find((t) => t.key === open) ?? null;
  return (
    <>
      <div className="grid grid-cols-4 gap-1.5 max-[420px]:grid-cols-2">
        {TILES.map((t) => {
          const n = counts[t.key];
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setOpen(t.key)}
              aria-haspopup="dialog"
              className="flex min-w-0 cursor-pointer items-center justify-between gap-1 rounded-lg border border-line-soft bg-white px-2 py-1.5 text-left transition-colors hover:border-[#cfd8e6] hover:bg-[#f8fafd] focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              <span className="flex min-w-0 items-center gap-1 truncate text-[11px] font-semibold text-muted">
                <span className={`size-1.5 flex-none rounded-full ${t.dot}`} aria-hidden />
                {t.label}
              </span>
              <span className={`flex-none text-[16px] leading-none font-extrabold tracking-[-0.02em] whitespace-nowrap tabular-nums ${n > 0 && t.tone ? t.tone : "text-ink"}`}>
                {n}
                <span className="ml-0.5 text-[10.5px] font-semibold text-faint">{t.unit}</span>
              </span>
            </button>
          );
        })}
      </div>
      {tile && <TileDialog tile={tile} count={counts[tile.key]} stops={stops} trips={trips} href={href} onClose={() => setOpen(null)} />}
    </>
  );
}

function TileDialog({
  tile,
  count,
  stops,
  trips,
  href,
  onClose,
}: {
  tile: (typeof TILES)[number];
  count: number;
  stops?: DeliveryStop[];
  trips?: DeliveryTrip[];
  href: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const driving = new Set((trips ?? []).filter((t) => t.status === "driving").map((t) => t.driver));
  const list =
    tile.key === "unsent"
      ? trips && trips.filter((t) => !t.sent)
      : stops && (tile.key === "planned" ? stops : stops.filter((s) => s.status === tile.key));

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-labelledby="delivery-tile-title"
      className="m-auto w-[min(440px,calc(100vw-24px))] rounded-2xl border border-line bg-white p-0 text-ink shadow-[0_24px_64px_-16px_rgba(16,24,64,0.35)] backdrop:bg-[#1b2140]/30 backdrop:backdrop-blur-[2px]"
    >
      <div className="px-5 pt-4 pb-5">
        <div className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${tile.dot}`} aria-hidden />
          <h2 id="delivery-tile-title" className="text-[16px] font-bold tracking-[-0.02em]">
            오늘 {tile.label}
          </h2>
          <span className={`text-[16px] font-extrabold tabular-nums ${count > 0 && tile.tone ? tile.tone : "text-ink"}`}>
            {count}
            <span className="ml-0.5 text-[12px] font-semibold text-faint">{tile.unit}</span>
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
            // 곳별 · 기사별 값이 아직 홈에 오지 않는 경우(실제 화면)
            <p className="rounded-xl bg-[#f6f8fb] px-4 py-4 text-[13px] text-muted">곳별 목록은 배차 화면에서 볼 수 있습니다.</p>
          ) : list.length === 0 ? (
            <p className="rounded-xl bg-[#f6f8fb] px-4 py-4 text-[13px] text-muted">해당하는 {tile.key === "unsent" ? "회전" : "곳"}이 없습니다.</p>
          ) : tile.key === "unsent" ? (
            <ul className="divide-y divide-line-soft">
              {(list as DeliveryTrip[]).map((t) => (
                <li key={`${t.driver}-${t.trip}`} className="flex items-center gap-2.5 py-2.5">
                  <span className="flex size-8 flex-none items-center justify-center rounded-full bg-[#fff4de] text-[12px] font-extrabold text-[#8a5300]" aria-hidden>
                    {t.driver.replace(/^기사\s*/, "").slice(0, 2)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold">{t.driver}</span>
                    <span className="block text-[11.5px] text-faint">
                      {t.vehicle} · {t.trip}회전 · {t.stops}곳{t.next ? ` · 첫 배송 ${t.next.time}` : ""}
                    </span>
                  </span>
                  <span className="flex-none rounded px-1.5 text-[11px] leading-[19px] font-bold text-[#b86200] ring-1 ring-[#f3d3a6]">기사님께 안 보냄</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-line-soft">
              {(list as DeliveryStop[]).map((s) => (
                <li key={`${s.time}-${s.place}`} className="flex items-center gap-2.5 py-2">
                  <span className="w-[50px] flex-none rounded-md bg-[#eef4fb] py-0.5 text-center text-[12px] font-bold text-brand-navy tabular-nums">{s.time}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold">{s.place}</span>
                    {s.driver && <span className="block text-[11.5px] text-faint">{s.driver}</span>}
                  </span>
                  <span className={`flex-none rounded px-1.5 text-[11px] leading-[19px] font-bold ${stopTag(s, driving).cls}`}>{stopTag(s, driving).label}</span>
                </li>
              ))}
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
