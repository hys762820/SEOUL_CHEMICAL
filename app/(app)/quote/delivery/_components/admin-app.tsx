"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadDeliveryStore } from "../actions";
import type { LockedTrip } from "../_lib/locks";
import type { OfficeLinkView } from "../_lib/driver-view";
import { weekdayName } from "../_lib/notes";
import { matchLocks, unsentLocks } from "../_lib/send-progress";
import { HistoryView } from "./history-view";
import { TodayBoard } from "./today-board";

const dayLabel = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} (${weekdayName(d)})`;

/**
 * 관리자 모드 화면: 오늘 · 내일 배송만 본다 ([오늘 배송] · [내일 배송] · [배송 완료] 세 탭).
 * 다른 날짜 링크 보내기·확정 풀기는 배차 화면(날짜 목록 · [확정 목록])에서 한다.
 */
export function AdminApp({ today, sampleMode }: { today: string; sampleMode: boolean }) {
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const [view, setView] = useState<"today" | "tomorrow" | "done">("today");
  const date = view === "tomorrow" ? tomorrow : today;
  // 오늘 확정 노선 (배차 화면이 DB 에 저장): 링크 없는 노선 안내 · 보낸 뒤 바뀐 노선 표시
  const [locks, setLocks] = useState<LockedTrip[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      loadDeliveryStore()
        .then((r) => {
          if (alive && r.ok) setLocks(r.store.locks[date] ?? []);
        })
        .catch(() => {});
    void load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [date]);

  const tabs = (
    <span className="flex items-center gap-3">
      관리자 모드
      {sampleMode && (
        <span className="rounded-md bg-[#fff4d6] px-2 py-0.5 text-[12.5px] font-semibold text-[#8a5a00]" title="배차 화면에서 샘플 모드를 켜 둔 상태입니다. 여기 보이는 것은 샘플(가짜) 기록입니다">
          샘플 모드
        </span>
      )}
      <span className="inline-flex rounded-lg bg-canvas p-0.5 text-[13px] font-semibold" role="tablist" aria-label="보기">
        {(
          [
            { v: "today", label: `오늘 배송 · ${dayLabel(today)}` },
            { v: "tomorrow", label: `내일 배송 · ${dayLabel(tomorrow)}` },
            { v: "done", label: "배송 완료" },
          ] as const
        ).map((o) => (
          <button
            key={o.v}
            type="button"
            role="tab"
            aria-selected={view === o.v}
            onClick={() => setView(o.v)}
            className={`cursor-pointer rounded-md px-3 py-1 ${view === o.v ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            {o.label}
          </button>
        ))}
      </span>
    </span>
  );
  if (view === "done") return <HistoryView tabs={tabs} />;

  return (
    <TodayBoard
      key={date}
      date={date}
      dayWord={view === "tomorrow" ? "내일" : "오늘"}
      title={tabs}
      changedOf={(l, links) => matchLocks(locks, links).changed.has(l.token)}
      onShowDone={() => setView("done")}
      topNote={(links) => <UnsentNote locks={locks} links={links} date={date} dayWord={view === "tomorrow" ? "내일" : "오늘"} />}
    />
  );
}

/** 오늘 확정했는데 기사님께 아직 링크를 안 보낸 노선 */
function UnsentNote({ locks, links, date, dayWord }: { locks: LockedTrip[]; links: OfficeLinkView[]; date: string; dayWord: string }) {
  const n = unsentLocks(locks, links.map((l) => ({ token: l.token, tripId: l.tripId, truckId: l.truckId, stopKey: l.stopKey, departed: l.departedAt != null }))).length;
  if (!n) return null;
  return (
    <p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-[13px] font-semibold text-[#8a5a00]">
      ⚠ {dayWord} 확정한 회전 중 기사님께 아직 링크를 안 보낸 회전 {n}개
      <Link href={`/quote/delivery?date=${date}&send=1`} className="ml-auto underline underline-offset-2">
        확정 목록에서 보내기 →
      </Link>
    </p>
  );
}
