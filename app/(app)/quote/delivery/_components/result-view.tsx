"use client";

import { useMemo } from "react";
import { fromMinutes, timeline } from "../_lib/dispatch";
import { DEPOT, REGION_BY_ID } from "../_lib/regions";
import { formatKg } from "../_lib/stops";
import { windowLabel, type TimeWindow } from "../_lib/time-window";
import { tonLabel, type Driver } from "../_lib/fleet";
import { driverWarnings, telOf, vehicleLine } from "../_lib/drivers";
import type { RoutedVehicle, Stop } from "../_lib/types";
import { KakaoMap, type MapVehicle } from "./kakao-map";
import { TimeWindowPicker } from "./time-window-picker";
import { badge, btn, VEHICLE_COLORS } from "./ui";

/** 노선 카드: 기사 차량번호·차 크기·전화 (기사 관리에 적어 둔 것) */
function DriverLine({ driver }: { driver?: Driver }) {
  if (!driver) return <div className="mt-1 text-[12px] text-[#b42318]">기사 관리에 없는 기사입니다. 실제 기사를 정하세요.</div>;
  const car = [driver.vehicleNo, vehicleLine(driver)].filter(Boolean).join(" · ");
  const warn = driverWarnings(driver);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
      <span>{car || "차량 정보 없음"}</span>
      {driver.phone?.trim() ? (
        <a href={`tel:${telOf(driver.phone)}`} className="font-semibold text-brand-sky hover:underline" title="전화 걸기 (휴대폰·전화 프로그램이 열립니다)">
          ☎ {driver.phone}
        </a>
      ) : null}
      {warn.map((w) => (
        <span key={w} className={badge.differ}>
          {w}
        </span>
      ))}
    </div>
  );
}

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
  onReorder,
  onMove,
  onReassign,
  onAddStop,
  candidatesFor,
  drivers,
  onlyLocked,
  editing,
  approved,
  endMin,
  onWindowChange,
  onReplanTrip,
  flagOf,
  onPullOut,
  onKeepFlag,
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
  /** 노선 안에서 i 번째 곳을 위(-1)·아래(+1)로 */
  onReorder: (tripId: string, i: number, dir: -1 | 1) => void;
  /** 노선 from 의 i 번째 곳을 노선 to 로 */
  onMove: (fromId: string, i: number, toId: string) => void;
  /** 노선을 다른 기사에게 */
  onReassign: (tripId: string, driverId: string) => void;
  /** 대기 목록의 아파트를 노선에 넣기 */
  onAddStop: (tripId: string, stopId: string) => void;
  /** 노선에 넣을 수 있는 대기 목록 아파트 */
  candidatesFor: (v: RoutedVehicle) => Stop[];
  drivers: Driver[];
  /** 확정 노선만 보기 (지도는 전체) */
  onlyLocked: boolean;
  /** 고친 노선의 길을 받는 중 */
  editing: boolean;
  approved: boolean;
  /** 복귀 마감 (분) */
  endMin: number;
  /** 약속 시간 정하기·고치기 (다시 배차하지 않는다) */
  onWindowChange: (stopId: string, w: TimeWindow | null) => void;
  /** 약속 시간에 맞춰 이 노선 순서만 다시 짜기 */
  onReplanTrip: (tripId: string) => void;
  /** 다른 곳에서 일정이 바뀐 곳이면 무엇이 바뀌었는지 (빨간 표시) */
  flagOf?: (stopId: string) => string | undefined;
  /** 빨간 표시: [노선에서 빼기] */
  onPullOut?: (stopId: string) => void;
  /** 빨간 표시: [그대로 두기] */
  onKeepFlag?: (stopId: string) => void;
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
        {editing && <p className="rounded bg-brand-sky-pale px-3 py-1.5 text-[12.5px] text-brand-navy">고친 노선의 길을 다시 받는 중…</p>}
        {vehicles.filter((v) => !onlyLocked || v.locked).map((v) => {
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
                {v.edited && <span className={badge.differ}>수정함</span>}
                <span className="text-[12.5px] text-muted">{region?.name}</span>
                {lateCount > 0 && <span className={badge.blocked}>약속 늦음 {lateCount}곳</span>}
                {v.truckDetourPct != null && (
                  <span className={badge.differ} title="화물차가 못 가는 길을 피해 승용차 기준 예상보다 많이 돌아갑니다. 이 노선 묶음을 한번 확인하세요.">
                    트럭 우회 +{v.truckDetourPct}%
                  </span>
                )}
                <span className={`ml-auto ${v.source === "estimate" ? badge.neutral : badge.ok}`} title={v.error}>
                  {v.source === "tmap" ? "화물차 경로" : v.error ? "추정 (길찾기 실패)" : "직선 추정"}
                </span>
              </button>
              {v.truckId && <DriverLine driver={drivers.find((d) => d.id === v.truckId)} />}
              {v.truckId && (
                <div className="mt-1.5 flex items-center gap-2 text-[12px] text-muted">
                  {!approved && lateCount > 0 && (
                    <button type="button" className={btn.small} disabled={editing} onClick={() => onReplanTrip(v.id)} title="약속 시간에 맞춰 이 노선 순서만 다시 짭니다">
                      이 노선 다시 짜기
                    </button>
                  )}
                  {!approved && (
                    <select
                      className="max-w-[160px] rounded border border-line bg-white px-1 py-0.5 text-[11.5px]"
                      value=""
                      disabled={editing}
                      onChange={(e) => e.target.value && onReassign(v.id, e.target.value)}
                      aria-label={`${v.id} 기사 바꾸기`}
                    >
                      <option value="">기사 바꾸기 →</option>
                      {drivers
                        .filter((d) => d.id !== v.truckId)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({tonLabel(d.capacityKg)}){d.active ? "" : " · 오늘 쉼"}
                          </option>
                        ))}
                    </select>
                  )}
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
                  const flag = flagOf?.(s.stopId);
                  return (
                    <li key={`${s.stopId}-${i}`} className={`flex flex-wrap items-start gap-2 rounded px-2 py-1.5 ${flag ? "border-2 border-[#d92d20] bg-[#fdecec]" : "bg-canvas"}`}>
                      <span className="mt-0.5 w-5 shrink-0 text-center font-bold" style={{ color: colorOf[v.id] }}>
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">
                          {urgentOf(s.stopId) && <span className={`${badge.blocked} mr-1`}>긴급</span>}
                          {st.apartment}
                        </div>
                        {flag && (
                          <div className="my-1 flex flex-wrap items-center gap-1.5">
                            <span className={badge.blocked}>일정 바뀜 · {flag}</span>
                            <button type="button" className={btn.small} disabled={editing} onClick={() => onPullOut?.(s.stopId)}>
                              노선에서 빼기
                            </button>
                            <button type="button" className={btn.small} onClick={() => onKeepFlag?.(s.stopId)}>
                              그대로 두기
                            </button>
                          </div>
                        )}
                        {approved ? (
                          st.timeWindow && (st.timeWindow.from != null || st.timeWindow.to != null) && (
                            <div className="text-[11.5px]">
                              <span className={t.late[i] > 0 ? badge.blocked : badge.info}>
                                약속 {windowLabel(st.timeWindow)}
                                {t.late[i] > 0 && ` · ${t.late[i]}분 늦음`}
                              </span>
                              {t.wait[i] > 0 && <span className="ml-1 text-muted">{t.wait[i]}분 기다림</span>}
                            </div>
                          )
                        ) : (
                          <div className="mt-0.5 flex flex-wrap items-start gap-1 text-[11.5px]">
                            <TimeWindowPicker
                              name={st.apartment}
                              value={st.timeWindow}
                              source={st.windowSource}
                              sheetValue={st.sheetWindow}
                              onChange={(w) => onWindowChange(s.stopId, w)}
                              freeLabel="+ 약속 시간"
                              lateMin={t.late[i]}
                            />
                            {t.wait[i] > 0 && <span className="pt-0.5 text-muted">{t.wait[i]}분 기다림</span>}
                          </div>
                        )}
                        <div className="text-[11.5px] text-faint">
                          {fromMinutes(t.arrive[i])} 도착 · 하차 {st.unloadMin}분 · {formatKg(s.pieceKg)}
                          {s.pieceKg < st.weightKg && ` (전체 ${formatKg(st.weightKg)} 중)`} · {st.unloadMethod}
                          {" · "}이동 {km(v.legs[i]?.distanceM ?? 0)} {dur(v.legs[i]?.durationMin ?? 0)}
                        </div>
                      </div>
                      {!approved && (
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <div className="flex gap-1">
                            <button type="button" className={btn.small} disabled={editing || i === 0} onClick={() => onReorder(v.id, i, -1)} aria-label={`${st.apartment} 앞으로`} title="한 칸 앞으로">
                              ▲
                            </button>
                            <button type="button" className={btn.small} disabled={editing || i === v.stops.length - 1} onClick={() => onReorder(v.id, i, 1)} aria-label={`${st.apartment} 뒤로`} title="한 칸 뒤로">
                              ▼
                            </button>
                            <button type="button" className={btn.small} disabled={editing} onClick={() => onExclude(s.stopId)} title="이 아파트를 빼고 다시 배차">
                              제외
                            </button>
                          </div>
                          {vehicles.length > 1 && (
                            <select
                              className="max-w-[150px] rounded border border-line bg-white px-1 py-0.5 text-[11.5px] text-muted"
                              value=""
                              disabled={editing}
                              onChange={(e) => e.target.value && onMove(v.id, i, e.target.value)}
                              aria-label={`${st.apartment} 다른 노선으로 옮기기`}
                            >
                              <option value="">옮기기 →</option>
                              {vehicles
                                .filter((o) => o.id !== v.id)
                                .map((o) => (
                                  <option key={o.id} value={o.id}>
                                    {o.id} ({formatKg(o.loadKg)})
                                  </option>
                                ))}
                            </select>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
                {!approved && (() => {
                  const cands = candidatesFor(v);
                  return cands.length > 0 ? (
                    <li className="px-2 py-1">
                      <select
                        className="w-full rounded border border-dashed border-brand-sky bg-white px-1.5 py-1 text-[12px] text-brand-navy"
                        value=""
                        disabled={editing}
                        onChange={(e) => e.target.value && onAddStop(v.id, e.target.value)}
                        aria-label={`${v.id}에 대기 목록 아파트 넣기`}
                      >
                        <option value="">+ 대기 목록에서 아파트 넣기 (같은 권역, 가까운 순)</option>
                        {cands.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.apartment} · {formatKg(s.weightKg)}
                          </option>
                        ))}
                      </select>
                    </li>
                  ) : null;
                })()}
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
