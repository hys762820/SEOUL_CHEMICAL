"use client";

// 배차 계획 맨 위 '🏭 출고 창고': 오늘 배달할 품목마다 어느 창고에서 나가는지 고른다 (기본 창고 없음, 다 골라야 배차).
// 운행마다 들를 창고는 그 운행에 든 품목들의 창고로 정해진다 (depots.ts applyDepots).
// 한 줄을 고르면 아직 안 고른 같은 품목 · 규격 줄도 같이 채운다. [창고 관리]에서 창고를 추가 · 고치기 · 지우기.
// 확정한 운행에 든 곳은 잠근다 (기사님께 간 창고와 달라지지 않게. 바꾸려면 확정 목록에서 확정 취소).

import { Fragment, useState } from "react";
import { lineDepotOf, type LineDepots } from "../_lib/line-depots";
import { formatKg, rowWeightKg } from "../_lib/stops";
import type { OrderRow, Stop } from "../_lib/types";
import { DepotAdmin } from "./depot-admin";
import { btn, input, sectionTitle } from "./ui";

type Line = { stopId: string; row: number };

const lineText = (o: OrderRow) => {
  const numeric = /^\s*[\d,.]+\s*$/.test(o.unitRaw);
  return `${o.item || "품목?"} ${o.unitRaw}${numeric ? "kg" : ""}×${o.bags ?? "?"}`;
};
const sameKind = (a: OrderRow, b: OrderRow) => a.item.trim() === b.item.trim() && a.unitRaw.trim() === b.unitRaw.trim();

export function LineDepotsTable({
  stops,
  depots,
  map,
  locked,
  onPick,
  onDepotsChanged,
}: {
  /** 오늘 배달할 곳 */
  stops: Stop[];
  depots: { id: string; name: string }[];
  map: LineDepots;
  /** 확정한 운행에 든 곳 (잠금) */
  locked: (stopId: string) => boolean;
  /** 줄들의 창고 바꾸기 (null = 지우기) */
  onPick: (lines: Line[], depotId: string | null) => void;
  /** 창고를 추가 · 고치거나 지웠을 때 */
  onDepotsChanged: () => void;
}) {
  const ids = new Set(depots.map((d) => d.id));
  const all = stops.flatMap((s) => s.orders.map((o) => ({ s, o, depot: lineDepotOf(map, o, ids, s.orders) })));
  const missing = all.filter((x) => !x.depot && !locked(x.s.id));
  const [open, setOpen] = useState<boolean | null>(null);
  const [win, setWin] = useState(false);
  const [bulk, setBulk] = useState("");
  // 처음엔 늘 펼쳐 둔다 ([접기]로 접음)
  const shown = open ?? true;
  const count = depots.map((d) => ({ d, n: all.filter((x) => x.depot === d.id).length })).filter((x) => x.n > 0);

  function pick(s: Stop, o: OrderRow, depotId: string) {
    // 아직 안 고른 같은 품목 · 규격 줄도 같이
    const same = depotId ? missing.filter((x) => x.o !== o && sameKind(x.o, o)).map((x) => ({ stopId: x.s.id, row: x.o.row })) : [];
    onPick([{ stopId: s.id, row: o.row }, ...same], depotId || null);
  }

  return (
    <section className={`rounded-xl border bg-white px-5 py-[18px] ${missing.length && depots.length ? "border-[#f5c76a]" : "border-line"}`}>
      <h2 className={sectionTitle}>
        🏭 출고 창고
        <span className="text-[12.5px] font-semibold text-muted">품목마다 나가는 창고. 운행마다 들를 창고는 자동으로 정해져요</span>
        <span className="ml-auto flex items-center gap-2">
          {all.length > 0 && !missing.length && (
            <button type="button" className={btn.small} onClick={() => setOpen(!shown)}>
              {shown ? "접기" : "펼치기"}
            </button>
          )}
          <button type="button" className={btn.secondary} onClick={() => setWin(true)}>
            창고 관리
          </button>
        </span>
      </h2>

      {!depots.length ? (
        <p className="m-0 text-[13.5px] font-semibold text-[#b54708]">등록한 창고가 없어요. [창고 관리]에서 창고를 먼저 넣어야 배차를 짤 수 있어요.</p>
      ) : !all.length ? (
        <p className="m-0 text-[13px] text-muted">이 날짜에 배달할 곳이 없어요.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            {missing.length ? (
              <b className="text-[#b54708]">창고 안 고른 품목 {missing.length}줄 — 다 골라야 배차를 짤 수 있어요</b>
            ) : (
              <b className="text-[#1e7a3c]">모두 고름</b>
            )}
            {count.map(({ d, n }) => (
              <span key={d.id} className="text-muted">
                · {d.name} {n}줄
              </span>
            ))}
            {missing.length > 0 && (
              <span className="ml-auto flex items-center gap-1.5 text-muted">
                안 고른 줄 전부
                <select className={`${input} h-8 w-[150px]`} value={bulk} onChange={(e) => setBulk(e.target.value)} aria-label="안 고른 줄 전부 채울 창고">
                  <option value="">창고 고르기</option>
                  {depots.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`${btn.secondary} h-8`}
                  disabled={!bulk}
                  onClick={() => {
                    onPick(missing.map((x) => ({ stopId: x.s.id, row: x.o.row })), bulk);
                    setBulk("");
                  }}
                >
                  채우기
                </button>
              </span>
            )}
          </div>
          {shown && (
            <table className="mt-3 w-full border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[12px] text-muted">
                  <th className="w-[28%] border-b border-line px-2 py-1.5 font-semibold">배달할 곳</th>
                  <th className="border-b border-line px-2 py-1.5 font-semibold">품목</th>
                  <th className="w-[90px] border-b border-line px-2 py-1.5 text-right font-semibold">무게</th>
                  <th className="w-[180px] border-b border-line px-2 py-1.5 font-semibold">출고 창고</th>
                </tr>
              </thead>
              <tbody>
                {stops.map((s) => (
                  <Fragment key={s.id}>
                    {s.orders.map((o, i) => {
                      const d = lineDepotOf(map, o, ids, s.orders) ?? "";
                      const kg = rowWeightKg(o);
                      return (
                        <tr key={`${s.id}-${o.row}`} className={i === s.orders.length - 1 ? "border-b border-line-soft" : ""}>
                          <td className="px-2 py-1.5 align-top">
                            {i === 0 && (
                              <>
                                <b className="text-ink">
                                  {locked(s.id) && "🔒 "}
                                  {s.apartment}
                                </b>
                                <span className="block truncate text-[12px] text-muted">{s.address}</span>
                              </>
                            )}
                          </td>
                          <td className="px-2 py-1.5">
                            {lineText(o)}
                            {o.quoteNo && <span className="ml-1.5 text-[11.5px] text-faint">{o.quoteNo}</span>}
                          </td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{kg != null ? formatKg(kg) : "-"}</td>
                          <td className="px-2 py-1">
                            <select
                              className={`${input} h-8 w-full disabled:opacity-60 ${d || locked(s.id) ? "" : "border-[#f5c76a] bg-[#fff8e6]"}`}
                              value={d}
                              disabled={locked(s.id)}
                              title={locked(s.id) ? "확정한 운행에 든 곳이라 바꿀 수 없어요. 바꾸려면 확정 목록에서 확정을 취소하세요" : undefined}
                              onChange={(e) => pick(s, o, e.target.value)}
                              aria-label={`${s.apartment} ${o.item} 출고 창고`}
                            >
                              <option value="">고르기</option>
                              {depots.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.name}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {win && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="창고 관리" onClick={() => setWin(false)}>
          <div className="max-h-[90vh] w-full max-w-[860px] overflow-auto rounded-xl bg-white px-5 py-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <DepotAdmin onChanged={onDepotsChanged} startAdding={!depots.length} />
            <div className="mt-3 flex justify-end">
              <button type="button" className={btn.secondary} onClick={() => setWin(false)}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
