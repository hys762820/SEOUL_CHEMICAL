"use client";

import { useMemo } from "react";
import { fromMinutes, timeline } from "../_lib/dispatch";
import { DEPOT, REGION_BY_ID } from "../_lib/regions";
import { formatKg } from "../_lib/stops";
import { windowLabel } from "../_lib/time-window";
import type { RoutedVehicle, Stop } from "../_lib/types";
import { KakaoMap, type MapVehicle } from "./kakao-map";
import { badge, btn, VEHICLE_COLORS } from "./ui";

const km = (m: number) => `${(m / 1000).toFixed(1)}km`;
const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}시간 ${min % 60}분` : `${min}분`);

export function ResultView({
  vehicles,
  stopById,
  departOf,
  urgentOf,
  focusId,
  onFocus,
  onExclude,
  onToggleLock,
  approved,
  endMin,
}: {
  vehicles: RoutedVehicle[];
  stopById: Record<string, Stop>;
  /** 노선별 출발 시각(분) */
  departOf: Record<string, number>;
  urgentOf: (stopId: string) => boolean;
  focusId: string | null;
  onFocus: (id: string | null) => void;
  onExclude: (stopId: string) => void;
  /** [확정] / [확정 풀기] */
  onToggleLock: (v: RoutedVehicle) => void;
  approved: boolean;
  /** 복귀 마감 (분) */
  endMin: number;
}) {
  // 지도 핀 번호: 기사 순서.노선 번호 (예: 2.1 = 두 번째 기사 1노선)
  const driverNo = useMemo(() => {
    const out: Record<string, number> = {};
    for (const v of vehicles) if (v.truckId && !(v.truckId in out)) out[v.truckId] = Object.keys(out).length + 1;
    return out;
  }, [vehicles]);
  const colorOf = useMemo(() => Object.fromEntries(vehicles.map((v, i) => [v.id, VEHICLE_COLORS[i % VEHICLE_COLORS.length]])), [vehicles]);

  const mapVehicles: MapVehicle[] = useMemo(
    () =>
      vehicles.map((v) => ({
        id: v.id,
        color: colorOf[v.id],
        path: v.path,
        stops: v.stops.flatMap((s, i) => {
          const st = stopById[s.stopId];
          const short = v.truckId ? `${driverNo[v.truckId] ?? "?"}.${v.tripNo}` : v.id.replace("호차", "");
          return st?.coord ? [{ coord: st.coord, label: `${short}-${i + 1}`, title: `${v.id} ${i + 1}번 ${st.apartment}` }] : [];
        }),
      })),
    [vehicles, stopById, colorOf, driverNo],
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_440px]">
      <div className="h-[640px] lg:sticky lg:top-20">
        <KakaoMap depot={DEPOT.coord} vehicles={mapVehicles} focusId={focusId} onPickVehicle={(id) => onFocus(id)} />
      </div>
      <div className="flex max-h-[640px] flex-col gap-3 overflow-y-auto pr-1">
        {focusId && (
          <button type="button" className={`${btn.small} self-start`} onClick={() => onFocus(null)}>
            전체 차량 보기
          </button>
        )}
        {vehicles.map((v) => {
          const unload = v.stops.map((s) => stopById[s.stopId]?.unloadMin ?? 30);
          const departMin = departOf[v.id] ?? 480;
          const t = timeline(departMin, v.legs, unload, v.stops.map((s) => stopById[s.stopId]?.timeWindow));
          const lateCount = t.late.filter((x) => x > 0).length;
          const late = t.back > endMin;
          const cap = v.capacityKg ?? (v.type === "5톤" ? 5000 : 4500);
          const pct = Math.round((v.loadKg / cap) * 100); // 배정된 차 기준
          const region = REGION_BY_ID[v.regionId];
          const active = focusId === v.id;
          return (
            <article
              key={v.id}
              className={`rounded-lg border p-3 ${v.locked ? "bg-[#f3fbf6]" : "bg-white"} ${active ? "border-brand-sky ring-2 ring-brand-sky/30" : v.locked ? "border-[#9fd8b4]" : "border-line"}`}
            >
              <button type="button" className="flex w-full cursor-pointer flex-wrap items-center gap-2 text-left" onClick={() => onFocus(active ? null : v.id)}>
                <span className="size-3 rounded-full" style={{ background: colorOf[v.id] }} />
                <b className="text-[15px]">{v.id}</b>
                <span className={badge.info}>{v.type} 차</span>
                {v.tripNo && <span className={badge.neutral}>{v.tripNo}노선</span>}
                {v.locked && <span className={badge.ok}>확정</span>}
                <span className="text-[12.5px] text-muted">{region?.name}</span>
                {lateCount > 0 && <span className={badge.blocked}>약속 늦음 {lateCount}곳</span>}
                {v.truckDetourPct != null && (
                  <span className={badge.differ} title="화물차가 못 가는 길을 피해 승용차 기준 예상보다 많이 돌아갑니다. 이 노선 묶음을 한번 확인하세요.">
                    트럭 우회 +{v.truckDetourPct}%
                  </span>
                )}
                <span className={`ml-auto ${v.source === "estimate" ? badge.neutral : badge.ok}`} title={v.error}>
                  {v.source === "tmap" ? "화물차 경로" : v.source === "kakao" ? "교통 반영" : v.error ? "추정 (길찾기 실패)" : "직선 추정"}
                </span>
              </button>
              {v.truckId && (
                <div className="mt-1.5 flex items-center gap-2 text-[12px] text-muted">
                  {v.locked ? "확정한 노선: 다시 배차해도 그대로 둡니다." : "전화로 확인했으면 확정해 두세요."}
                  <button
                    type="button"
                    className={`${btn.small} ml-auto`}
                    onClick={() => onToggleLock(v)}
                    title={v.locked ? "이 노선과 이 기사의 뒤 노선 확정을 풉니다" : "이 노선과 이 기사의 앞 노선을 확정합니다"}
                  >
                    {v.locked ? "확정 풀기" : "확정"}
                  </button>
                </div>
              )}
              <div className="mt-1.5 grid grid-cols-3 gap-2 text-[12px] text-muted">
                <div>
                  적재 <b className="text-ink">{formatKg(v.loadKg)}</b> ({pct}%)
                  {v.loadKg < 4500 && <span className="ml-1 text-[#8a5a00]">미달</span>}
                </div>
                <div>
                  {fromMinutes(departMin)} → 복귀 <b className={late ? "text-[#b42318]" : "text-ink"}>{fromMinutes(t.back)}</b>
                  {late && <span className="ml-1 text-[#b42318]">마감 {fromMinutes(endMin)} 넘음</span>}
                </div>
                <div>
                  총 <b className="text-ink">{km(t.totalDistanceM)}</b>
                </div>
              </div>
              <ol className="mt-2 flex flex-col gap-1 text-[12.5px]">
                {v.stops.map((s, i) => {
                  const st = stopById[s.stopId];
                  if (!st) return null;
                  return (
                    <li key={`${s.stopId}-${i}`} className="flex items-start gap-2 rounded bg-canvas px-2 py-1.5">
                      <span className="mt-0.5 w-5 shrink-0 text-center font-bold" style={{ color: colorOf[v.id] }}>
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">
                          {urgentOf(s.stopId) && <span className={`${badge.blocked} mr-1`}>긴급</span>}
                          {st.apartment}
                        </div>
                        {st.timeWindow && (st.timeWindow.from != null || st.timeWindow.to != null) && (
                          <div className="text-[11.5px]">
                            <span className={t.late[i] > 0 ? badge.blocked : badge.info}>
                              약속 {windowLabel(st.timeWindow)}
                              {t.late[i] > 0 && ` · ${t.late[i]}분 늦음`}
                            </span>
                            {t.wait[i] > 0 && <span className="ml-1 text-muted">{t.wait[i]}분 기다림</span>}
                          </div>
                        )}
                        <div className="text-[11.5px] text-faint">
                          {fromMinutes(t.arrive[i])} 도착 · 하차 {st.unloadMin}분 · {formatKg(s.pieceKg)}
                          {s.pieceKg < st.weightKg && ` (전체 ${formatKg(st.weightKg)} 중)`} · {st.unloadMethod}
                          {" · "}이동 {km(v.legs[i]?.distanceM ?? 0)} {dur(v.legs[i]?.durationMin ?? 0)}
                        </div>
                      </div>
                      {!approved && (
                        <button type="button" className={btn.small} onClick={() => onExclude(s.stopId)} title="이 아파트를 빼고 다시 배차">
                          제외
                        </button>
                      )}
                    </li>
                  );
                })}
                <li className="flex items-center gap-2 px-2 py-1 text-[12px] text-muted">
                  <span className="w-5 text-center">↩</span>
                  창고 복귀 {fromMinutes(t.back)} · {km(t.returnLeg.distanceM)} {dur(t.returnLeg.durationMin)}
                </li>
              </ol>
            </article>
          );
        })}
      </div>
    </div>
  );
}
