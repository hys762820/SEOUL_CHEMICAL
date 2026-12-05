"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { loadDeliveryStore } from "../actions";
import { loadLinkDates, removeLinksOn } from "../link-actions";
import type { LockedTrip } from "../_lib/locks";
import { matchLocks, unsentLocks } from "../_lib/send-progress";
import { btn } from "./ui";
import { DateField } from "./date-field";
import { hoverX } from "./ui";
import { weekdayName } from "../_lib/notes";
import { LinkAdmin } from "./link-admin";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const dayLabel = (d: string) => `${md(d)} (${weekdayName(d)})`;

/**
 * 관리자 모드 화면. 열면 오늘 링크가 있으면 오늘, 없으면 링크가 있는 가장 가까운 날짜로 연다.
 * 링크가 있는 날짜는 버튼으로 보여 주고, 다른 날짜는 달력으로 고른다.
 */
export function AdminApp({ today }: { today: string }) {
  // 배차 화면 [관리자 모드 열기]는 ?date= 로 그 날짜를 연다
  const asked = useSearchParams().get("date");
  const askedOk = !!asked && /^\d{4}-\d{2}-\d{2}$/.test(asked);
  const [date, setDate] = useState(askedOk ? asked! : today);
  const [dates, setDates] = useState<{ date: string; count: number }[]>([]);
  // 사람이 날짜를 직접 골랐는지 (고른 뒤에는 자동으로 옮기지 않는다)
  const picked = useRef(askedOk);

  // 확정한 노선 (배차 화면이 DB 에 저장). 링크가 없는 노선은 '아직 안 보냄'으로 보여 준다
  const [locks, setLocks] = useState<Record<string, LockedTrip[]>>({});
  useEffect(() => {
    let alive = true;
    loadDeliveryStore()
      .then((r) => {
        if (alive && r.ok) setLocks(r.store.locks);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [date]);

  useEffect(() => {
    let alive = true;
    const load = () =>
      loadLinkDates()
        .then((r) => {
          if (!alive || !r.ok) return;
          setDates(r.dates);
          // 처음 한 번만: 사람이 날짜를 고르기 전이면 맞는 날짜로 옮긴다
          if (!picked.current && r.dates.length && !r.dates.some((d) => d.date === today)) setDate(r.dates[0].date);
          picked.current = true;
        })
        .catch(() => {});
    void load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [today]);

  // ✕: 그 날짜 기사 링크를 모두 지운다 (보낸 링크는 더 열리지 않음)
  async function removeDate(d: string, count: number) {
    if (!window.confirm(`${dayLabel(d)} 기사 링크 ${count}개를 모두 지울까요?

이미 보낸 링크는 더 열리지 않고, 진행·알림 기록도 같이 지워집니다.`)) return;
    const r = await removeLinksOn(d);
    if (!r.ok) return window.alert(r.error);
    const rest = dates.filter((x) => x.date !== d);
    setDates(rest);
    if (d === date) setDate(rest[0]?.date ?? today);
  }

  const choose = (d: string) => {
    picked.current = true;
    setDate(d);
  };

  return (
    <LinkAdmin
      date={date}
      dateLabel={dayLabel(date)}
      vehicles={null}
      stopById={{}}
      departOf={{}}
      departMin={8 * 60}
      fill
      changedOf={(l, links) => matchLocks(locks[date] ?? [], links).changed.has(l.token)}
      unsentRows={(links) =>
        unsentLocks(locks[date] ?? [], links)
          .sort((a, b) => a.driverName.localeCompare(b.driverName) || a.tripNo - b.tripNo)
          .map((l) => (
            <div
              key={`${l.truckId}:${l.tripNo}`}
              className="grid min-h-11 grid-cols-[minmax(110px,170px)_minmax(80px,auto)_48px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-dashed border-[#f5d48a] bg-[#fff8e6] px-3 py-1 text-[13px]"
            >
              <span className="min-w-0 truncate">
                <b className="text-ink">{l.driverName}</b> <span className="text-[11.5px] text-muted">{l.tripNo}노선</span>
              </span>
              <span className="flex flex-wrap items-center gap-1">
                {l.stops.map((_, i) => (
                  <span key={i} className="inline-flex rounded border border-line bg-line-soft px-1.5 py-px text-[11.5px] leading-[16px] font-bold text-muted">
                    {i + 1}
                  </span>
                ))}
              </span>
              <span className="text-right text-[12.5px] text-muted tabular-nums">{l.stops.length}곳</span>
              <span className="font-semibold text-[#8a5a00]">아직 기사에게 안 보냄</span>
              <Link href="/quote/delivery" className={btn.small}>
                배차 화면에서 보내기 →
              </Link>
            </div>
          ))
      }
      dateSlot={
        <span className="flex flex-wrap items-center gap-2">
          관리자 모드
          {dates.map((d) => (
            <span key={d.date} className="group relative inline-flex">
              <button
                type="button"
                onClick={() => choose(d.date)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[13px] font-semibold ${
                  d.date === date ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink hover:border-brand-sky"
                }`}
              >
                {d.date === today ? "오늘" : md(d.date)}({weekdayName(d.date)}) {d.count}노선
              </button>
              <button
                type="button"
                className={hoverX}
                aria-label={`${dayLabel(d.date)} 기사 링크 지우기`}
                title="이 날짜 기사 링크 모두 지우기"
                onClick={() => void removeDate(d.date, d.count)}
              >
                ✕
              </button>
            </span>
          ))}
          <DateField
            className="rounded-md border border-line px-2 py-1 text-[13px] font-normal"
            value={date}
            onChange={(e) => e.target.value && choose(e.target.value)}
            aria-label="다른 날짜"
            title="다른 날짜"
          />
        </span>
      }
    />
  );
}
