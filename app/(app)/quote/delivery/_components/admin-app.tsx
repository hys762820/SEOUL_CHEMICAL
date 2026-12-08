"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadDeliveryStore } from "../actions";
import { loadLinkDates } from "../link-actions";
import type { LockedTrip } from "../_lib/locks";
import type { OfficeLinkView } from "../_lib/driver-view";
import { weekdayName } from "../_lib/notes";
import { matchLocks, unsentLocks } from "../_lib/send-progress";
import { HistoryView } from "./history-view";
import { PhonePreviewButton } from "./phone-preview";
import { TodayBoard } from "./today-board";

const dayLabel = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} (${weekdayName(d)})`;

/**
 * 관리자 모드 화면: 오늘 · 내일 배송만 본다 ([오늘 배송] · [내일 배송] · [배송 완료] 세 탭).
 * 다른 날짜 링크 보내기·확정 풀기는 배차 화면(날짜 목록 · [확정 목록])에서 한다.
 */
export function AdminApp({ today, sampleMode }: { today: string; sampleMode: boolean }) {
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const [view, setView] = useState<"today" | "tomorrow" | "other" | "sample" | "done">("today");
  // [다른 날짜 ▾]: 누르면 확정·링크가 있는 날짜 목록이 뜨고, 고르면 그 날짜 운행을 본다
  const [otherDate, setOtherDate] = useState("");
  const date = view === "tomorrow" ? tomorrow : view === "other" && otherDate ? otherDate : today;
  const dayWord = view === "tomorrow" ? "내일" : view === "other" ? dayLabel(date) : view === "sample" ? "샘플" : "오늘";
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
        <OtherDates today={today} tomorrow={tomorrow} picked={view === "other" ? otherDate : ""} onPick={(d) => (setOtherDate(d), setView("other"))} />
        {/* [임시 · 나중에 지움] 🎲 샘플로 만든 시험 운행만 보는 칸 (오늘 날짜, 실제 운행과 섞이지 않게) */}
        <button
          type="button"
          role="tab"
          aria-selected={view === "sample"}
          onClick={() => setView("sample")}
          className={`cursor-pointer rounded-md border border-dashed px-3 py-1 ${view === "sample" ? "border-[#c9a227] bg-[#fff4d6] text-[#8a5a00] shadow-sm" : "border-transparent text-muted hover:text-ink"}`}
          title="🎲 샘플로 만든 시험 운행 (실제 운행과 따로)"
        >
          샘플 날짜
        </button>
      </span>
      {/* [임시 · 나중에 지움] 카톡 안 켜고 기사님 화면 보기 (phone-preview.tsx) */}
      <PhonePreviewButton date={date} dateLabel={dayLabel(date)} />
    </span>
  );
  if (view === "done") return <HistoryView tabs={tabs} />;

  return (
    <TodayBoard
      key={`${date}-${view === "sample" ? "sample" : "real"}`}
      sample={view === "sample"}
      date={date}
      dayWord={dayWord}
      title={tabs}
      changedOf={(l, links) => matchLocks(locks, links).changed.has(l.token)}
      onShowDone={() => setView("done")}
      topNote={(links) => (view === "sample" ? null : <UnsentNote locks={locks} links={links} date={date} dayWord={dayWord} />)}
    />
  );
}

/** [다른 날짜 ▾]: 오늘·내일 말고 확정·링크가 있는 날짜. 누를 때 목록을 읽는다 */
function OtherDates({ today, tomorrow, picked, onPick }: { today: string; tomorrow: string; picked: string; onPick: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ date: string; sent: number; toSend: number; done: number; ended: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  function toggle() {
    const next = !open;
    setOpen(next);
    if (!next) return;
    setList(null);
    setError(null);
    loadLinkDates()
      .then((r) => (r.ok ? setList(r.dates.filter((d) => d.date !== today && d.date !== tomorrow)) : setError(r.error)))
      .catch(() => setError("날짜를 읽지 못했습니다"));
  }
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest("[data-other-dates]") && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <span className="relative" data-other-dates>
      <button
        type="button"
        role="tab"
        aria-selected={!!picked}
        aria-expanded={open}
        onClick={toggle}
        className={`cursor-pointer rounded-md px-3 py-1 ${picked ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
      >
        {picked ? `다른 날짜 · ${dayLabel(picked)}` : "다른 날짜"} ▾
      </button>
      {open && (
        <div className="absolute top-full left-0 z-20 mt-1 min-w-[230px] rounded-lg border border-line bg-white p-1 text-[13px] shadow-lg">
          {error ? (
            <p className="px-3 py-2 text-[#b42318]">{error}</p>
          ) : !list ? (
            <p className="px-3 py-2 text-muted">불러오는 중…</p>
          ) : !list.length ? (
            <p className="px-3 py-2 text-muted">다른 날짜에 확정한 운행이 없습니다.</p>
          ) : (
            list.map((d) => (
              <button
                key={d.date}
                type="button"
                onClick={() => (onPick(d.date), setOpen(false))}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-1.5 text-left hover:bg-canvas ${d.date === picked ? "font-bold text-brand-navy" : "text-ink"}`}
              >
                <span>
                  {dayLabel(d.date)}
                  {d.date < today && <span className="ml-1 text-[12px] font-normal text-muted">지난 날짜</span>}
                </span>
                <span className="text-[12px] font-normal text-muted">
                  {d.ended ? "✓ 끝" : [d.sent ? `보냄 ${d.sent}` : "", d.toSend ? `안 보냄 ${d.toSend}` : ""].filter(Boolean).join(" · ") || "확정만"}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </span>
  );
}

/** 오늘 확정했는데 기사님께 아직 링크를 안 보낸 노선 */
function UnsentNote({ locks, links, date, dayWord }: { locks: LockedTrip[]; links: OfficeLinkView[]; date: string; dayWord: string }) {
  const n = unsentLocks(locks, links.map((l) => ({ token: l.token, tripId: l.tripId, truckId: l.truckId, stopKey: l.stopKey, departed: l.departedAt != null }))).length;
  if (!n) return null;
  return (
    <p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-[13px] font-semibold text-[#8a5a00]">
      ⚠ {dayWord} 확정한 운행 중 기사님께 아직 링크를 안 보낸 운행 {n}개
      <Link href={`/quote/delivery?date=${date}&send=1`} className="ml-auto underline underline-offset-2">
        확정 목록에서 보내기 →
      </Link>
    </p>
  );
}
