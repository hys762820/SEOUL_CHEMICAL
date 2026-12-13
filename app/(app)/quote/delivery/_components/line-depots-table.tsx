"use client";

// 배차 계획 맨 위 '출고 창고': 오늘 배달할 품목마다 어느 창고에서 나가는지 고른다 (기본 창고 없음, 다 골라야 배차).
// 운행마다 들를 창고는 그 운행에 든 품목들의 창고로 정해진다 (depots.ts applyDepots).
// 한 줄을 고르면 아직 안 고른 같은 품목 · 규격 줄도 같이 채운다. [창고 관리]에서 창고를 추가 · 고치기 · 지우기.
// 확정한 운행에 든 곳은 잠근다 (기사님께 간 창고와 달라지지 않게. 바꾸려면 확정 목록에서 확정 취소).

import { DIALOG_OVERLAY, DIALOG_PANEL, DIALOG_PAD } from "@/lib/shared/dialog-style";
import { Fragment, useEffect, useState } from "react";
import { isAutoLine, lineDepotOf, type LineAuto, type LineDepots } from "../_lib/line-depots";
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
  auto,
  locked,
  onPick,
  onDepotsChanged,
  compact = false,
  open = false,
}: {
  /** 접힌 줄을 밖에서 펼칠 때 ('다시 고르기 ▾' → 출고 창고 다시 고르기) */
  open?: boolean;
  /** 기사님을 고른 뒤 화면: 다 골랐으면 한 줄로 접는다 ([바꾸기]로 펼침). 안 고른 건 · 지난번 창고로 채운 건이 있으면 펼침 */
  compact?: boolean;
  /** 오늘 배달할 곳 */
  stops: Stop[];
  depots: { id: string; name: string }[];
  map: LineDepots;
  /** 지난번 창고로 자동으로 채운 줄: 노란 칸 + '지난번 창고' (직접 고르면 사라짐) */
  auto: LineAuto;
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
  const [win, setWin] = useState(false);
  // 창고 관리 창: 바깥을 눌러도 닫지 않는다(고치던 이름·주소가 사라지지 않게). Esc·[닫기]로 닫는다(2026-12-13).
  // 입력칸·선택 상자 안에서 누른 Esc는 닫지 않는다(쓰던 내용이 사라지지 않게, 2026-12-13 PR 검토).
  useEffect(() => {
    if (!win) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "Escape" && !t?.closest("input, textarea, select, [contenteditable=true]")) setWin(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [win]);
  const autoN = all.filter((x) => x.depot && isAutoLine(auto, x.o)).length;
  const count = depots.map((d) => ({ d, n: all.filter((x) => x.depot === d.id).length })).filter((x) => x.n > 0);

  const summary = count.map(({ d, n }) => (
    <span key={d.id} className="text-muted">
      · {d.name} {n}건
    </span>
  ));

  function pick(s: Stop, o: OrderRow, depotId: string) {
    // 아직 안 고른 같은 품목 · 규격 줄도 같이
    const same = depotId ? missing.filter((x) => x.o !== o && sameKind(x.o, o)).map((x) => ({ stopId: x.s.id, row: x.o.row })) : [];
    onPick([{ stopId: s.id, row: o.row }, ...same], depotId || null);
  }

  // 기사님 고른 뒤: 창고가 다 정해졌으면(지난번 창고로 채운 것 포함, 2026-12-10) 안 보인다 ('다시 고르기 ▾' → 출고 창고 다시 고르기로 펼침)
  if (compact && !open && depots.length > 0 && all.length > 0 && !missing.length) return null;

  return (
    <section id="line-depots" className={`scroll-mt-24 rounded-card shadow-card border bg-white px-5 py-[18px] ${missing.length && depots.length ? "border-[#f5c76a]" : "border-line"}`}>
      <h2 className={sectionTitle}>출고 창고</h2>

      {/* 한 줄: 왼쪽 상태 · 오른쪽 '창고 추가·수정은 창고 관리' (기사님 칸의 '기사 관리 ↗'와 같은 모양. 새 탭이 아니라 창이라 ↗ 없음) */}
      <div className="flex flex-wrap items-center gap-2 text-body">
        {!depots.length ? (
          <b className="text-body text-[#b54708]">등록한 창고가 없어요. 창고 관리에서 창고를 먼저 넣어야 배차를 짤 수 있어요.</b>
        ) : !all.length ? (
          <span className="text-muted">이 날짜에 배달할 곳이 없어요.</span>
        ) : (
          <>
            {!missing.length && <b className="text-[#1e7a3c]">모두 고름</b>}
            {autoN > 0 && <span className="rounded bg-[#fff4db] px-1.5 py-0.5 text-body font-semibold text-[#8a5a00]">지난번 창고로 채운 것 {autoN}건 — 맞는지 확인해 주세요</span>}
            {summary}
          </>
        )}
        <button type="button" className="ml-auto cursor-pointer font-semibold text-brand-navy underline" onClick={() => setWin(true)}>
          창고 관리 ↗
        </button>
      </div>

      {depots.length > 0 && all.length > 0 && (
        <>
          {(
            <table className="mt-3 w-auto min-w-[60%] border-collapse text-body">
              <thead>
                <tr className="text-left text-sub text-muted">
                  {/* 칸 너비는 글자 길이에 맞춰 브라우저가 나눈다 (고정 너비 없음). 창고 칸만 고르기 칸 너비 */}
                  <th className="border-b border-line px-6 py-1.5 font-semibold whitespace-nowrap">견적번호</th>
                  <th className="border-b border-line px-6 py-1.5 font-semibold">배달할 곳</th>
                  <th className="border-b border-line px-6 py-1.5 font-semibold">품목</th>
                  <th className="border-b border-line px-6 py-1.5 text-right font-semibold whitespace-nowrap">무게</th>
                  <th className="border-b border-line px-6 py-1.5 font-semibold">출고 창고</th>
                </tr>
              </thead>
              <tbody>
                {stops.map((s) => (
                  <Fragment key={s.id}>
                    {s.orders.map((o, i) => {
                      const d = lineDepotOf(map, o, ids, s.orders) ?? "";
                      const wasAuto = !!d && isAutoLine(auto, o);
                      const kg = rowWeightKg(o);
                      return (
                        <tr key={`${s.id}-${o.row}`} className={i === s.orders.length - 1 ? "border-b border-line-soft" : ""}>
                          <td className="px-6 py-2 align-middle text-sub whitespace-nowrap text-muted tabular-nums">{o.quoteNo || "-"}</td>
                          <td className="px-6 py-2 align-middle">
                            {i === 0 && (
                              <>
                                <b className="text-ink">
                                  {locked(s.id) && "🔒 "}
                                  {s.apartment}
                                </b>
                                <span className="block text-sub text-muted">{s.address}</span>
                              </>
                            )}
                          </td>
                          <td className="px-6 py-2 align-middle">{lineText(o)}</td>
                          <td className="px-6 py-2 text-right align-middle whitespace-nowrap tabular-nums">{kg != null ? formatKg(kg) : "-"}</td>
                          <td className="px-6 py-1.5 align-middle">
                            {wasAuto && <span className="mb-0.5 block text-sub font-semibold text-[#8a5a00]">지난번 창고</span>}
                            <select
                              className={`${input} h-8 w-[220px] disabled:opacity-60 ${(d && !wasAuto) || locked(s.id) ? "" : "border-[#f5c76a] bg-[#fff8e6]"}`}
                              value={d}
                              disabled={locked(s.id)}
                              title={locked(s.id) ? "확정한 운행에 든 곳이라 바꿀 수 없어요. 바꾸려면 확정 목록에서 확정을 취소하세요" : wasAuto ? "같은 품목을 지난번에 보낸 창고로 채웠어요. 다르면 바꾸세요" : undefined}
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
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} role="dialog" aria-modal="true" aria-label="창고 관리">
          <div className={`max-h-[90vh] w-full max-w-[860px] overflow-auto ${DIALOG_PANEL} ${DIALOG_PAD}`} onClick={(e) => e.stopPropagation()}>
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
