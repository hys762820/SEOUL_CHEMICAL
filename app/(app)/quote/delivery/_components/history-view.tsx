"use client";

// 관리자 모드 [배송 완료] 탭: 다 끝난 노선을 날짜별로 본다 (표 quote_delivery_history).
// 기록 보관 기한은 여기서 고른다 (기본 1년). 기한이 지난 기록은 이 화면을 열 때 지운다.

import { useEffect, useState } from "react";
import { loadDeliveryHistory, saveHistoryKeep } from "../link-actions";
import { hhmm } from "../_lib/driver-core";
import type { HistoryRoute, HistoryStop } from "../_lib/driver-view";
import { weekdayName } from "../_lib/notes";
import { badge, input, sectionTitle } from "./ui";

const KEEP_OPTIONS: { months: number; label: string }[] = [
  { months: 3, label: "3개월" },
  { months: 6, label: "6개월" },
  { months: 12, label: "1년" },
  { months: 36, label: "3년" },
];

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const t = (ms: number | null) => (ms == null ? "-" : hhmm(ms));

const RESULT: Record<HistoryStop["result"], { label: string; cls: string }> = {
  done: { label: "완료", cls: badge.ok },
  auto: { label: "자동 완료", cls: badge.differ },
  failed: { label: "못 내림", cls: badge.issue },
  skipped: { label: "빠짐", cls: badge.neutral },
};

export function HistoryView({ tabs }: { tabs: React.ReactNode }) {
  const [routes, setRoutes] = useState<HistoryRoute[] | null>(null);
  const [keep, setKeep] = useState(12);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string[] | null>(null);

  useEffect(() => {
    let alive = true;
    loadDeliveryHistory()
      .then((r) => {
        if (!alive) return;
        if (!r.ok) return setError(r.error);
        setRoutes(r.routes);
        setKeep(r.keepMonths);
      })
      .catch(
        (e) => alive && setError(e instanceof Error ? e.message : String(e)),
      );
    return () => {
      alive = false;
    };
  }, []);

  async function changeKeep(months: number) {
    const before = keep;
    if (
      months < before &&
      !window.confirm(
        `보관 기한을 줄이면 ${KEEP_OPTIONS.find((o) => o.months === months)?.label}보다 오래된 기록은 다음에 열 때 지워집니다. 바꿀까요?`,
      )
    )
      return;
    setKeep(months);
    const r = await saveHistoryKeep(months);
    if (!r.ok) {
      setKeep(before);
      setError(r.error);
    }
  }

  // 날짜별로 묶기 (최근 날짜부터)
  const days: { date: string; list: HistoryRoute[] }[] = [];
  for (const r of routes ?? []) {
    const last = days[days.length - 1];
    if (last?.date === r.date) last.list.push(r);
    else days.push({ date: r.date, list: [r] });
  }
  // 처음엔 가장 최근 날짜만 펼친다
  const opened = open ?? (days[0] ? [days[0].date] : []);
  const toggle = (d: string) =>
    setOpen(
      opened.includes(d) ? opened.filter((x) => x !== d) : [...opened, d],
    );

  return (
    <section className="flex h-[calc(100dvh-112px)] min-h-[480px] flex-col overflow-hidden rounded-xl border border-line bg-white px-5 py-[18px]">
      <h2 className={sectionTitle}>
        {tabs}
        <label className="ml-auto flex items-center gap-2 text-[12.5px] font-semibold text-muted">
          기록 보관
          <select
            className={input}
            value={keep}
            onChange={(e) => void changeKeep(Number(e.target.value))}
            aria-label="기록 보관 기한"
          >
            {KEEP_OPTIONS.map((o) => (
              <option key={o.months} value={o.months}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </h2>
      {error && (
        <p className="mb-3 text-[13px] font-semibold text-[#b42318]">{error}</p>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
        {!routes && !error && (
          <p className="py-6 text-center text-[13px] text-muted">
            불러오는 중…
          </p>
        )}
        {routes && !days.length && (
          <p className="py-10 text-center text-[13px] text-muted">
            아직 끝난 운행이 없습니다. 운행이 다 끝나면 여기에 날짜별로
            남습니다.
          </p>
        )}
        {days.map(({ date, list }) => {
          const stops = list.flatMap((r) => r.stops);
          const n = (k: HistoryStop["result"]) =>
            stops.filter((s) => s.result === k).length;
          const isOpen = opened.includes(date);
          return (
            <div key={date} className="rounded-lg border border-line">
              <button
                type="button"
                className="flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3 text-left text-[13px] hover:bg-black/[.02]"
                onClick={() => toggle(date)}
                aria-expanded={isOpen}
              >
                <span className="text-faint">{isOpen ? "▾" : "▸"}</span>
                <b className="text-[14px] text-ink">
                  {md(date)} ({weekdayName(date)})
                </b>
                <span className="text-muted">
                  기사 {byDriver(list).length}명 · 운행 {list.length}개
                </span>
                <span className="text-ink">완료 {n("done") + n("auto")}곳</span>
                {n("failed") > 0 && (
                  <span className={badge.issue}>못 내림 {n("failed")}</span>
                )}
                {n("skipped") > 0 && (
                  <span className={badge.neutral}>빠짐 {n("skipped")}</span>
                )}
              </button>
              {isOpen && (
                <div className="flex flex-col gap-3 border-t border-line-soft bg-canvas px-4 py-3">
                  {/* 기사마다 카드 하나. 칸 너비는 모두 같아 위아래로 줄이 맞는다 */}
                  {byDriver(list).map((g) => {
                    const st = g.trips.flatMap((r) => r.stops);
                    const bad = st.filter((x) => x.result === "failed").length;
                    return (
                      <div
                        key={g.name}
                        className="overflow-hidden rounded-lg border border-line bg-white"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-[#f3f6fa] px-4 py-2.5">
                          <b className="text-[15px] text-ink">{g.name}</b>
                          <span className="text-[12.5px] text-muted">
                            운행 {g.trips.length}개 · {st.length}곳
                          </span>
                          <span className="ml-auto text-[12.5px] tabular-nums text-muted">
                            {t(g.trips[0].departedAt)} 출발 →{" "}
                            {t(g.trips[g.trips.length - 1].finishedAt)} 끝
                          </span>
                          {bad > 0 ? (
                            <span className={badge.issue}>못 내림 {bad}</span>
                          ) : (
                            <span className={badge.ok}>모두 완료</span>
                          )}
                        </div>
                        <table className="w-full table-fixed border-collapse text-[13px]">
                          <colgroup>
                            <col className="w-[52px]" />
                            <col />
                            <col className="w-[130px]" />
                            <col className="w-[72px]" />
                            <col className="w-[72px]" />
                            <col className="w-[96px]" />
                            <col className="w-[26%]" />
                          </colgroup>
                          <thead>
                            <tr className="text-left text-[11.5px] text-muted">
                              {[
                                "#",
                                "아파트",
                                "약속",
                                "도착",
                                "끝",
                                "결과",
                                "메모",
                              ].map((h, i) => (
                                <th
                                  key={h}
                                  className={`border-b border-line-soft py-1.5 font-semibold ${i === 0 ? "pl-4" : ""}`}
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          {g.trips.map((r, i) => (
                            <tbody key={r.token}>
                              <TripRows
                                r={r}
                                n={i + 1}
                                multi={g.trips.length > 1}
                              />
                            </tbody>
                          ))}
                        </table>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** 기사별로 묶고, 노선은 출발 순 (1노선 · 2노선 …) */
function byDriver(
  list: HistoryRoute[],
): { name: string; trips: HistoryRoute[] }[] {
  const out: { name: string; trips: HistoryRoute[] }[] = [];
  for (const r of list) {
    const g = out.find((x) => x.name === r.driver);
    if (g) g.trips.push(r);
    else out.push({ name: r.driver, trips: [r] });
  }
  const start = (r: HistoryRoute) =>
    r.departedAt ?? r.plannedStart ?? r.finishedAt;
  for (const g of out) g.trips.sort((a, b) => start(a) - start(b));
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

function TripRows({
  r,
  n,
  multi,
}: {
  r: HistoryRoute;
  n: number;
  multi: boolean;
}) {
  return (
    <>
      {/* 노선이 하나면 기사 머리줄에 출발·끝이 있어 이 줄은 뺀다 */}
      {multi && (
        <tr>
          <td
            colSpan={7}
            className="border-b border-line-soft bg-[#fafbfc] px-4 py-1.5 text-[12.5px] text-muted"
          >
            <b className="mr-2 text-ink">{n}번째 운행</b>
            <span className="tabular-nums">
              출발 {t(r.departedAt)} → 끝 {t(r.finishedAt)}
            </span>
          </td>
        </tr>
      )}
      {r.stops.map((s) => (
        <tr key={s.seq} className="border-b border-line-soft last:border-b-0">
          <td className="py-2 pl-4 text-muted tabular-nums">{s.seq}</td>
          <td
            className="truncate py-2 pr-3 font-semibold text-ink"
            title={s.apt}
          >
            {s.apt}
          </td>
          <td className="py-2 text-muted">{s.promise ?? "-"}</td>
          <td className="py-2 tabular-nums">{t(s.arrivedAt)}</td>
          <td className="py-2 tabular-nums">{t(s.doneAt ?? s.failedAt)}</td>
          <td className="py-2">
            <span className={RESULT[s.result].cls}>
              {RESULT[s.result].label}
            </span>
          </td>
          <td className="truncate py-2 text-muted" title={s.note ?? undefined}>
            {s.note ?? ""}
          </td>
        </tr>
      ))}
    </>
  );
}
