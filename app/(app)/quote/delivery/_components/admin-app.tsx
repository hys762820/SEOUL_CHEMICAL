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
import { DayCalendar, type DayMark } from "./day-calendar";
import { PhonePreviewButton } from "./phone-preview";
import { TodayBoard } from "./today-board";

type View = "today" | "tomorrow" | "other" | "sample" | "sampleDone" | "done";

const dayLabel = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))} (${weekdayName(d)})`;

/**
 * 관리자 모드 화면: 오늘 · 내일 배송만 본다 ([오늘 배송] · [내일 배송] · [배차 이력] 세 탭).
 * 다른 날짜 링크 보내기·확정 풀기는 배차 화면(날짜 목록 · [확정 목록])에서 한다.
 */
export function AdminApp({ today, sampleMode, realSend = false, mailFrom = null }: { today: string; sampleMode: boolean; /** REAL_SEND_ENABLED (배차 이력 메일 '모의 발송') */ realSend?: boolean; /** 메일 보내는 계정 */ mailFrom?: string | null }) {
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  // 다른 날짜 탭은 뺐다(2026-12-08): 지난 날은 [배차 이력], 안 끝난 지난 날짜는 배차 화면 날짜 목록에서 본다
  const [view, setView] = useState<View>("today");
  // [📅 다른 날짜]에서 고른 날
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
        {/* 오늘 · 내일 말고 다른 날: 달력 (확정 · 보냄 · 끝남 · 지난 날짜 남음을 색으로) */}
        <OtherDay
          today={today}
          picked={view === "other" ? otherDate : ""}
          onPick={(d) => (d === today ? setView("today") : d === tomorrow ? setView("tomorrow") : (setOtherDate(d), setView("other")))}
        />
        <button
          type="button"
          role="tab"
          aria-selected={view === "done"}
          onClick={() => setView("done")}
          className={`cursor-pointer rounded-md px-3 py-1 ${view === "done" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
        >
          배차 이력
        </button>
      </span>
      {/* [임시 · 나중에 지움] 샘플 날짜 · 샘플 배차 이력 · 기사님 화면 보기 · 🎲 샘플을 펼침 메뉴 하나로 */}
      <TestMenu view={view} date={date} onView={setView} />
    </span>
  );
  if (view === "done" || view === "sampleDone") return <HistoryView key={view} tabs={tabs} sample={view === "sampleDone"} realSend={realSend} mailFrom={mailFrom} />;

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

/** 펼침 상자: 바깥을 누르면 닫힌다 */
function usePopover(attr: string) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest(`[${attr}]`) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open, attr]);
  return [open, setOpen] as const;
}

/** [📅 다른 날짜]: 달력에서 고른다. 확정·링크가 있는 날은 색으로 */
function OtherDay({ today, picked, onPick }: { today: string; picked: string; onPick: (date: string) => void }) {
  const [open, setOpen] = usePopover("data-other-day");
  const [marks, setMarks] = useState<Record<string, DayMark>>({});
  const [error, setError] = useState<string | null>(null);
  function toggle() {
    setOpen(!open);
    if (open) return;
    setError(null);
    loadLinkDates()
      .then((r) => {
        if (!r.ok) return setError(r.error);
        setMarks(
          Object.fromEntries(
            r.dates.map((d) => [d.date, d.ended ? "ended" : d.date < today ? "late" : "locked"] as const),
          ),
        );
      })
      .catch(() => setError("날짜를 읽지 못했습니다"));
  }
  return (
    <span className="relative" data-other-day>
      <button
        type="button"
        role="tab"
        aria-selected={!!picked}
        aria-expanded={open}
        onClick={toggle}
        className={`cursor-pointer rounded-md px-3 py-1 ${picked ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
      >
        📅 {picked ? dayLabel(picked) : "다른 날짜"} ▾
      </button>
      {open && (
        <div className="absolute top-full left-0 z-30 mt-1.5 rounded-xl border border-line bg-white p-3 font-normal shadow-lg">
          {error && <p className="mb-2 text-[12.5px] font-semibold text-[#b42318]">{error}</p>}
          <DayCalendar today={today} value={picked} marks={marks} onPick={(d) => (onPick(d), setOpen(false))} />
        </div>
      )}
    </span>
  );
}

/** [임시 · 나중에 지움] 🧪 시험 ▾ : 샘플 날짜 · 샘플 배차 이력 · 기사님 화면 보기 · 🎲 샘플 */
function TestMenu({ view, date, onView }: { view: View; date: string; onView: (v: View) => void }) {
  const [open, setOpen] = usePopover("data-test-menu");
  const now = view === "sample" ? "샘플 날짜" : view === "sampleDone" ? "샘플 배차 이력" : "";
  const item = (v: View, label: string) => (
    <button
      type="button"
      onClick={() => (onView(v), setOpen(false))}
      className={`block w-full cursor-pointer rounded-md px-3 py-2 text-left text-[13.5px] font-semibold hover:bg-canvas ${view === v ? "bg-[#fff4d6] text-[#8a5a00]" : "text-ink"}`}
    >
      {label}
    </button>
  );
  return (
    <span className="relative" data-test-menu>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`cursor-pointer rounded-md border border-dashed px-3 py-1 text-[13px] font-semibold ${now ? "border-[#c9a227] bg-[#fff4d6] text-[#8a5a00]" : "border-line text-muted hover:text-ink"}`}
        title="임시: 시험용 기능 (나중에 지움)"
      >
        🧪 시험{now && ` · ${now}`} ▾
      </button>
      {open && (
        <div className="absolute top-full left-0 z-30 mt-1.5 w-[210px] rounded-xl border border-line bg-white p-1.5 shadow-lg">
          {item("sample", "샘플 날짜")}
          {item("sampleDone", "샘플 배차 이력")}
          <div className="my-1 border-t border-line-soft" />
          <PhonePreviewButton date={date} menu />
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
