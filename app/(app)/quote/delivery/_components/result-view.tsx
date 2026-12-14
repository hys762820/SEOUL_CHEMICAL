"use client";

import { tripLabel } from "../_lib/trip-label";
import { useEffect, useMemo, useRef, useState } from "react";
import { canCarry, DEFAULT_UNLOAD_MIN, fromMinutes, soloLabel, soloOfTrip, timeline, type Rest } from "../_lib/dispatch";
import { restNote } from "../_lib/rest-note";
import { formatKg } from "../_lib/stops";
import { windowLabel, type TimeWindow } from "../_lib/time-window";
import { tonLabel, type Driver, type TripSchedule } from "../_lib/fleet";
import { driverLabel, driverWarnings, EMPLOYMENT_LABEL, vehicleLine } from "../_lib/drivers";
import type { RoutedVehicle, Stop } from "../_lib/types";
import type { DepotNote, DepotStep } from "../_lib/depots";
import { KakaoMap, type MapVehicle } from "./kakao-map";
import { mapVehiclesOf } from "./map-vehicles";
import { TimeWindowPicker } from "./time-window-picker";

/** 70 → "1시간 10분" */
function durLabel(m: number): string {
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return h ? (r ? `${h}시간 ${r}분` : `${h}시간`) : `${r}분`;
}
import { badge, btn, VEHICLE_COLORS, rowToggle } from "./ui";

/** 기사 이름에 마우스를 올리면: 차량번호 · 차 크기 · 전화 (기사 관리에 적어 둔 것) */
function driverTip(driver?: Driver): string {
  if (!driver) return "기사 관리에 없는 기사";
  return [driver.vehicleNo, vehicleLine(driver), driver.phone?.trim() && driver.phone].filter(Boolean).join(" · ") || "차량 정보 없음";
}

/** 이보다 오래 기다릴 때만 '⏳ N분 대기'를 보인다 */
const WAIT_SHOW_MIN = 30;
const ICON = "inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-tag text-muted hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-30";

const km = (m: number) => `${(m / 1000).toFixed(1)}km`;
/** 배달지 번호 → ①②… (20 넘으면 (21)) */
const circled = (n: number) => (n >= 1 && n <= 20 ? String.fromCharCode(0x2460 + n - 1) : `(${n})`);
const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}시간 ${min % 60}분` : `${min}분`);

export function ResultView({
  vehicles,
  stopById,
  departOf,
  sched,
  restRule,
  depotNotes,
  depotLoads,
  depots,
  onDepotPick,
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
  sentIds,
  editing,
  approved: approvedAll,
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
  /** 노선별 일정 (출발·쉬는 자리). 노선 안에서 쉬면 그 배송지 아래, 창고에서 쉬면 노선 머리에 적는다 */
  sched: Record<string, TripSchedule>;
  /** 휴식 설정 (점심이 범위 밖으로 밀린 이유를 적을 때) */
  restRule: Rest | null;
  /** 운행마다 창고 상차 시간 알림 (열기 전 · 점심 대기, 마감 지남) */
  depotNotes: Record<string, { wait: number; startWait: number; notes: DepotNote[]; steps: DepotStep[] }>;
  /** 운행마다 창고에서 싣는 배달지 번호 (창고 id → 1부터) */
  depotLoads: Record<string, Record<string, number[]>>;
  /** 출발지(창고) 목록. 2곳 이상이면 운행 카드에서 이 운행의 출발지를 바꾼다 */
  depots: { id: string; name: string; coord: { lat: number; lng: number } }[];
  /** 이 운행만 출발지 바꾸기 (빈 값 = 운행 번호대로) */
  onDepotPick: (tripId: string, depotId: string) => void;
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
  /** 기사님께 보낸 운행: 보이기만 하고 못 고친다 (잠금). 고치려면 [확정 목록]에서 확정 취소 */
  sentIds?: Set<string>;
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
  // 곳을 누르면 아래에 하차·이동 거리 (노선:순서)
  const [openRows, setOpenRows] = useState<Set<string>>(new Set());
  const toggleRow = (k: string) =>
    setOpenRows((prev) => {
      const n = new Set(prev);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const colorOf = useMemo(() => Object.fromEntries(vehicles.map((v, i) => [v.id, VEHICLE_COLORS[i % VEHICLE_COLORS.length]])), [vehicles]);

  const mapVehicles: MapVehicle[] = useMemo(() => mapVehiclesOf(vehicles, vehicles, stopById), [vehicles, stopById]);

  // 큰 화면: 결과 상자는 화면 한 장 높이 (2026-12-10). 페이지(오른쪽 스크롤)가 끝까지 내려가 상자가 화면에 꽉 찬 뒤에야
  // 노선 목록이 안에서 내려간다 (목록 스크롤바는 숨김). 목록 칸 밖에서 휠을 내리면 페이지가 먼저 끝까지 가고, 그다음 목록.
  // 목록 칸 안에서는 목록만 움직이고 페이지는 위로도 아래로도 안 움직인다.
  // 지도 위 휠은 지도 확대·축소라 뺀다.
  const listRef = useRef<HTMLDivElement>(null);
  // 배달지 줄 [⋯] 메뉴: Esc 나 메뉴 바깥을 누르면 닫는다 (날짜 메뉴 · 희망 시간 창과 같게)
  useEffect(() => {
    const openMenus = () => document.querySelectorAll<HTMLDetailsElement>("details[data-row-menu][open]");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") openMenus().forEach((d) => d.removeAttribute("open"));
    };
    const onDown = (e: PointerEvent) => {
      openMenus().forEach((d) => {
        if (!d.contains(e.target as Node)) d.removeAttribute("open");
      });
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    // 휠 한 칸씩 툭툭 움직이지 않게, 목표 위치까지 매 프레임 조금씩 따라간다
    let target = el.scrollTop;
    let raf = 0;
    const step = () => {
      const d = target - el.scrollTop;
      if (Math.abs(d) < 0.5) {
        el.scrollTop = target;
        raf = 0;
        return;
      }
      el.scrollTop += d * 0.2;
      raf = requestAnimationFrame(step);
    };
    const glide = (dy: number) => {
      if (!raf) target = el.scrollTop;
      target = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, target + dy));
      if (!raf) raf = requestAnimationFrame(step);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY === 0 || !window.matchMedia("(min-width: 1024px)").matches) return;
      const t = e.target as Node | null;
      const grid = el.parentElement?.parentElement;
      if (!grid || !t || grid.firstElementChild?.contains(t)) return;
      const pageLeft = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      const box = grid.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) return;
      const at = raf ? target : el.scrollTop;
      const atEnd = e.deltaY > 0 ? at + el.clientHeight >= el.scrollHeight - 1 : at <= 0;
      if (el.contains(t)) {
        // 목록 칸 안: 목록만 움직이고 페이지는 위로도 아래로도 안 움직인다
        e.preventDefault();
        if (!atEnd) glide(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY);
        return;
      }
      // 목록 칸 밖: 내릴 때는 페이지가 먼저 끝까지, 올릴 때는 목록 먼저 맨 위까지
      if (atEnd || (e.deltaY > 0 && pageLeft > 1)) return;
      e.preventDefault();
      // 줄 단위 휠(deltaMode 1)은 픽셀로 바꾼다
      glide(e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY);
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="grid gap-4 lg:h-[calc(100dvh-10rem)] lg:min-h-[420px] lg:grid-cols-[minmax(0,1fr)_440px]">
      <div className="h-[640px] lg:h-full">
        <KakaoMap depots={depots} vehicles={mapVehicles} focusId={focusId} onPickVehicle={(id) => onFocus(id)} />
      </div>
      {/* 오른쪽 칸: [전체 차량 보기]는 목록 위에 따로 (목록을 내려도 카드와 안 겹침) */}
      <div className="flex flex-col gap-2 lg:min-h-0">
      {focusId && (
        <button type="button" className={`${btn.small} shrink-0 self-start`} onClick={() => onFocus(null)}>
          전체 차량 보기
        </button>
      )}
      {/* 안쪽 여백: 끝 카드 테두리와 고른 카드 테두리(ring)가 목록 칸 가장자리에서 잘리지 않게 */}
      <div ref={listRef} className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-[3px] lg:pt-[3px] lg:pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {editing && <p className="rounded bg-brand-sky-pale px-3 py-1.5 text-body text-brand-navy">고친 운행의 길을 다시 받는 중…</p>}
        {vehicles.filter((v) => !onlyLocked || v.locked).map((v) => {
          // 보낸 운행은 잠금: 순서 · 기사 · 약속 시간 · 아파트 넣기 · 다시 짜기 · 확정 풀기를 못 한다
          const sent = !!sentIds?.has(v.id);
          const approved = approvedAll || sent;
          const unload = v.stops.map((s) => stopById[s.stopId]?.unloadMin ?? DEFAULT_UNLOAD_MIN);
          const departMin = departOf[v.id] ?? 480;
          // 출발 창고를 떠나는 시각: 들르는 창고에서 기다린 시간은 출발이 늦은 게 아니다 (departOf 는 기다림까지 더한 값)
          const leaveMin = departMin - ((depotNotes[v.id]?.wait ?? 0) - (depotNotes[v.id]?.startWait ?? 0));
          const t = timeline(departMin, v.legs, unload, v.stops.map((s) => stopById[s.stopId]?.timeWindow), sched[v.id]?.spot);
          // 2노선부터: 앞 노선이 창고에 돌아온 시각 · 다시 싣는 시간 (쉴 때가 됐으면 실으면서 쉼)
          const prev = v.tripNo && v.tripNo > 1 ? vehicles.find((x) => x.truckId === v.truckId && x.tripNo === v.tripNo! - 1) : undefined;
          const prevStart = prev ? (departOf[prev.id] ?? 480) : 0;
          const prevT = prev
            ? timeline(prevStart, prev.legs, prev.stops.map((s) => stopById[s.stopId]?.unloadMin ?? DEFAULT_UNLOAD_MIN), prev.stops.map((s) => stopById[s.stopId]?.timeWindow), sched[prev.id]?.spot)
            : null;
          const restAtDepot = !!sched[v.id]?.depotRest;
          // 이 노선에서 쉬는데 점심이 범위 밖으로 밀렸으면 언제·왜 (주황)
          const sc = sched[v.id];
          const note =
            sc && (sc.spot || sc.depotRest)
              ? restNote(sc.restFrom, sc.issue, restRule, (trip, stop) => {
                  const o = vehicles.find((x) => x.id === sc.issue?.tripIds[trip]);
                  const st = stopById[o?.stops[stop]?.stopId ?? ""];
                  return st && { apt: st.apartment, window: st.timeWindow };
                })
              : null;
          const lateCount = t.late.filter((x) => x > 0).length;
          const driver = v.truckId ? drivers.find((d) => d.id === v.truckId) : undefined;
          // 마지막 운행은 창고에 오지 않고 퇴근 (기사님·용달 모두): 마지막 하차 끝으로 마감을 본다
          const lastTrip = !vehicles.some((x) => x.truckId && x.truckId === v.truckId && (x.tripNo ?? 1) > (v.tripNo ?? 1));
          const home = !!v.truckId && lastTrip && t.leave.length > 0;
          const endAt = home ? t.leave[t.leave.length - 1] : t.back;
          const late = endAt > endMin;
          const cap = v.capacityKg ?? (v.type === "5톤" ? 5000 : 4500);
          const pct = Math.round((v.loadKg / cap) * 100); // 배정된 차 기준
          const active = focusId === v.id;
          const solo = soloOfTrip(v, stopById);
          return (
            <article
              key={v.id}
              onClick={(e) => {
                // 카드 빈 곳을 누르면 지도에 이 노선만 (다시 누르면 전체). 버튼·고르기 칸을 누른 건 빼고
                if ((e.target as HTMLElement).closest("button,select,a,details,input,label")) return;
                onFocus(active ? null : v.id);
              }}
              title={active ? "누르면 전체 운행 보기" : "누르면 지도에 이 운행만"}
              className={`cursor-pointer rounded-card border p-3 ${v.locked ? "bg-[#f3fbf6]" : "bg-white"} ${active ? "border-brand-sky ring-2 ring-brand-sky/30" : v.locked ? "border-[#9fd8b4]" : "border-line"}`}
            >
              {/* 머리줄: ● 기사(누르면 바꾸기) · N노선 · 표시 | [확정]. 차량번호·차 크기·전화는 마우스를 올리면 */}
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="size-3 shrink-0 cursor-pointer rounded-full" style={{ background: colorOf[v.id] }} onClick={() => onFocus(active ? null : v.id)} aria-label={`${v.id} 지도에서 보기`} />
                <span className={`relative inline-flex items-center gap-1 text-body font-bold text-ink ${v.truckId && !approved ? "cursor-pointer rounded px-1 hover:bg-canvas" : ""}`} title={driverTip(driver)}>
                  {driver ? driverLabel(driver) : (v.driverName ?? tripLabel(v.id))}
                  {v.tripNo && <span>· {v.tripNo}번째 운행</span>}
                  {v.truckId && !approved && (
                    <>
                      <span className="text-tag text-faint">▾</span>
                      <select
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={v.truckId}
                        disabled={editing}
                        onChange={(e) => e.target.value !== v.truckId && onReassign(v.id, e.target.value)}
                        aria-label={`${tripLabel(v.id)} 기사 바꾸기`}
                      >
                        {!driver && <option value={v.truckId}>{v.driverName ?? tripLabel(v.id)}</option>}
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {/* 용달은 괄호 하나로: 'OOO (용달 · 4.5톤)' */}
                            {d.employment === "contract" ? `${d.name} (${EMPLOYMENT_LABEL.contract} · ${tonLabel(d.capacityKg)})` : `${driverLabel(d)} (${tonLabel(d.capacityKg)})`}
                            {d.active || d.id === v.truckId ? "" : " · 오늘 쉼"}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </span>
                {v.locked && <span className={badge.ok}>확정</span>}
                {v.edited && <span className={badge.differ}>수정함</span>}
                {solo && (
                  <span className={solo === "관공서" ? badge.gov : badge.solo} title={solo === "관공서" ? "관공서: 혼자 가는 운행, 큰 차(25톤) 기사님만" : "지하(또는 메모에 독차)라 다른 곳과 섞지 않고 혼자 갑니다"}>
                    {soloLabel(solo)}
                  </span>
                )}
                {(["excel", "history"] as const).map((from) => {
                  const n = v.stops.filter((x) => stopById[x.stopId]?.orders.some((o) => o.borrowed === from)).length;
                  return n > 0 ? (
                    <span
                      key={from}
                      className={from === "excel" ? badge.differ : badge.neutral}
                      title={from === "excel" ? "엑셀로 확정한 곳이라 남겨 둔 엑셀 내용으로 보여 줍니다" : "이력관리로 확정한 곳이라 이력관리 내용으로 보여 줍니다"}
                    >
                      {from === "excel" ? "엑셀에서 가져옴" : "이력관리에서 가져옴"} {n}곳
                    </span>
                  ) : null;
                })}
                {lateCount > 0 && <span className={badge.blocked}>약속 늦음 {lateCount}곳</span>}
                {v.source === "car" && (
                  <span className={badge.differ} title="TMAP 화물차 길찾기 오늘 사용량이 다 떨어져 승용차 길로 계산했습니다. 트럭이 못 가는 길이 섞였을 수 있어요.">
                    승용차 길
                  </span>
                )}
                {v.source === "estimate" && (
                  <span className={badge.neutral} title={v.error}>
                    {v.quota ? "임시 (TMAP 사용량 부족)" : v.error ? "임시 (길찾기 실패)" : "임시"}
                  </span>
                )}
                <span className="ml-auto flex items-center gap-1.5">
                  {!approved && lateCount > 0 && (
                    <button type="button" className={btn.small} disabled={editing} onClick={() => onReplanTrip(v.id)} title="약속 시간에 맞춰 이 운행 순서만 다시 짭니다">
                      다시 짜기
                    </button>
                  )}
                  {sent && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#e4e7ec] px-1.5 py-0.5 text-sub font-bold text-[#475467]" title="기사님께 보낸 운행이라 여기서는 못 고쳐요. 고치려면 [확정 목록]에서 [확정 취소]">
                      🔒 기사님께 보냄
                    </span>
                  )}
                  {v.truckId && !sent && (
                    <button
                      type="button"
                      className={v.locked ? btn.small : btn.primary}
                      onClick={() => onToggleLock(v)}
                      title={v.locked ? "이 운행과 이 기사의 뒤 운행 확정을 풉니다" : "이 운행과 이 기사의 앞 운행을 확정합니다"}
                    >
                      {v.locked ? "확정 풀기" : "확정"}
                    </button>
                  )}
                </span>
              </div>
              {v.truckId && !driver && <div className="mt-1 text-body text-red-700">기사 관리에 없는 기사입니다. 실제 기사를 정하세요.</div>}
              {driver && driverWarnings(driver).length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {driverWarnings(driver).map((w) => (
                    <span key={w} className={badge.differ}>
                      {w}
                    </span>
                  ))}
                </div>
              )}
              {/* 요약: 실은 무게 / 차 톤수 (%) · 출발 → 복귀 · 총 거리 */}
              <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sub text-muted tabular-nums">
                <span>
                  <b className="text-ink">{formatKg(v.loadKg)}</b> / {formatKg(cap)} ({pct}%)
                  {/* 한 곳이 차 톤수를 조금 넘으면 나누지 않고 싣는다 (dispatch.ts OVERLOAD_OK).
                      도로교통법 시행령 제22조: 화물차 적재중량은 110% 이내면 된다. 넘으면(직접 옮긴 경우 등) 빨간 경고 */}
                  {v.loadKg > cap + 1e-6 &&
                    (canCarry(cap, v.loadKg, true) ? (
                      <span className="ml-1.5" title="도로교통법 시행령 제22조: 화물차는 차 톤수의 110%까지 실을 수 있어요">
                        · 허용 범위 안 (110%까지)
                      </span>
                    ) : (
                      <b className="ml-1.5 text-red-700" title="차 톤수의 110%를 넘으면 과적이에요. 다른 차로 나누세요">
                        과적 {formatKg(v.loadKg - cap)} 초과
                      </b>
                    ))}
                </span>
                <span>
                  {fromMinutes(leaveMin)} → {home && "배송 끝 "}<b className={late ? "text-red-700" : "text-ink"}>{fromMinutes(endAt)}</b>
                  {home && <span className="ml-1">· 퇴근</span>}
                  {late && <span className="ml-1 text-red-700">마감 {fromMinutes(endMin)} 넘음</span>}
                </span>
                <span>총 {km(t.totalDistanceM)}</span>
              </div>
              {/* 하루 흐름: 시각 | 표시 | 내용. 앞 운행 뒤 상차·휴식 → 창고(들르는 순서대로, 몇 번 짐을 싣는지) → 배달지 → 복귀 */}
              <ol className="mt-2 flex flex-col text-body">
                {prevT && (
                  <li className="flex items-center gap-2 rounded bg-canvas px-1 py-1 text-sub text-muted tabular-nums">
                    <span className="w-[38px] shrink-0">{fromMinutes(prevT.back)}</span>
                    <span className="w-5 shrink-0 text-center" aria-hidden />
                    <span>
                      창고에서 <b className="text-ink">{restAtDepot ? "상차·휴식" : "상차"}</b> {durLabel(leaveMin - prevT.back)}
                      {restAtDepot && note && <span className="ml-1 font-semibold text-[#b54708]">· {note}</span>}
                    </span>
                  </li>
                )}
                {[...(v.depot ? [v.depot] : []), ...(v.pickups ?? [])].map((d, i) => {
                  const at = i === 0 ? leaveMin : depotNotes[v.id]?.steps.find((x) => x.id === d.id)?.min;
                  const seqs = depotLoads[v.id]?.[d.id] ?? [];
                  const notes = (depotNotes[v.id]?.notes ?? []).filter((n) => n.id === d.id);
                  return (
                    <li key={`depot-${d.id}`} className="flex items-center gap-2 rounded bg-canvas px-1 py-1 tabular-nums">
                      <span className="w-[38px] shrink-0 text-muted">{at != null ? fromMinutes(at) : ""}</span>
                      <span className="w-5 shrink-0 text-center" aria-hidden />
                      {i === 0 && depots.length > 1 ? (
                        <select
                          className="min-w-0 rounded border border-line bg-white px-1 py-0.5 text-body font-semibold text-ink disabled:opacity-60"
                          value={v.depotPick ?? ""}
                          disabled={editing || sent}
                          onChange={(e) => onDepotPick(v.id, e.target.value)}
                          aria-label={`${tripLabel(v.id)} 먼저 들를 창고`}
                          title="먼저 들를 창고를 바꿀 수 있어요"
                        >
                          <option value="">{v.depotPick ? "앱이 정한 순서" : d.name}</option>
                          {depots.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <b className="min-w-0 truncate text-ink">{d.name}</b>
                      )}
                      <span className="ml-auto flex shrink-0 items-center gap-1.5 text-body">
                        {seqs.length > 0 && (
                          <span className="font-semibold text-brand-navy" title={`${seqs.map((n) => `${n}번`).join(", ")} 배달지 짐을 여기서 싣기`}>
                            {seqs.map(circled).join("")} 싣기
                          </span>
                        )}
                        {/* 출발 창고의 '대기'는 창고 열기 전이라 늦게 떠나는 것뿐이라 안 적는다 (들르는 창고 대기 · 마감만) */}
                        {notes.filter((n) => i > 0 || n.kind !== "wait").map((n, k) =>
                          n.kind === "closed" ? (
                            <b key={k} className="text-red-700" title={`${fromMinutes(n.until)} 상차 마감 지남 (${fromMinutes(n.at)} 도착 예정, ${n.min}분 늦음)`}>
                              마감
                            </b>
                          ) : (
                            <span key={k} className="text-[#b54708]" title={`${fromMinutes(n.until)}부터 상차라 ${n.min}분 기다려요`}>
                              {n.min}분 대기
                            </span>
                          ),
                        )}
                      </span>
                    </li>
                  );
                })}
                {v.stops.map((s, i) => {
                  const st = stopById[s.stopId];
                  if (!st) return null;
                  const flag = flagOf?.(s.stopId);
                  const key = `${v.id}:${i}`;
                  const isOpen = openRows.has(key);
                  return (
                    <li key={`${s.stopId}-${i}`} className={`border-t border-line-soft px-1 py-1.5 first:border-t-0 ${flag ? "rounded border-2 border-red-700 bg-red-50" : ""}`}>
                      {/* 1줄: 순서 · 아파트 | 무게 · ▲ ▼ ⋯ / 2줄: 도착 · 희망 시간 · 대기 */}
                      <div className="flex cursor-pointer items-center gap-2" onClick={rowToggle(() => toggleRow(key))}>
                        <span className="w-[38px] shrink-0 text-muted tabular-nums" title="도착 예정">
                          {fromMinutes(t.arrive[i])}
                        </span>
                        <span className="w-5 shrink-0 text-center font-bold" style={{ color: colorOf[v.id] }}>
                          {i + 1}
                        </span>
                        <button type="button" className="min-w-0 flex-1 cursor-pointer truncate text-left font-semibold text-ink hover:text-brand-navy" data-row-toggle aria-expanded={isOpen} title={`${st.apartment} · 누르면 하차·이동 거리`}>
                          {urgentOf(s.stopId) && <span className={`${badge.blocked} mr-1`}>긴급</span>}
                          {st.apartment}
                        </button>
                        <span className="w-[44px] shrink-0 text-right font-semibold text-ink tabular-nums">{formatKg(s.pieceKg)}</span>
                        {!approved && (
                          <span className="flex shrink-0 items-center gap-0.5">
                            <button type="button" className={ICON} disabled={editing || i === 0} onClick={() => onReorder(v.id, i, -1)} aria-label={`${st.apartment} 앞으로`} title="한 칸 앞으로">
                              ▲
                            </button>
                            <button type="button" className={ICON} disabled={editing || i === v.stops.length - 1} onClick={() => onReorder(v.id, i, 1)} aria-label={`${st.apartment} 뒤로`} title="한 칸 뒤로">
                              ▼
                            </button>
                            <details className="relative" data-row-menu>
                              <summary className={`${ICON} list-none`} aria-label={`${st.apartment} 더 보기`} title="제외 · 다른 운행으로 옮기기">
                                ⋯
                              </summary>
                              {/* 폭: 글자 길이만큼 (200~320px). '추가 기사 1 · 1번째 운행 (5톤)'처럼 길어도 톤수까지 보이게 */}
                              <div className="absolute right-0 z-20 mt-1 flex w-max max-w-[320px] min-w-[200px] flex-col rounded-lg border border-line bg-white p-1 text-body shadow-[0_8px_24px_rgba(16,24,40,0.14)]">
                                <button
                                  type="button"
                                  className="cursor-pointer rounded px-2 py-1.5 text-left text-red-700 hover:bg-red-50"
                                  disabled={editing}
                                  onClick={(e) => {
                                    e.currentTarget.closest("details")?.removeAttribute("open");
                                    onExclude(s.stopId);
                                  }}
                                >
                                  제외 (빼고 다시 배차)
                                </button>
                                {vehicles
                                  .filter((o) => o.id !== v.id)
                                  .map((o) => (
                                    <button
                                      key={o.id}
                                      type="button"
                                      className="cursor-pointer truncate rounded px-2 py-1.5 text-left hover:bg-canvas"
                                      title={`${tripLabel(o.id)} (${formatKg(o.loadKg)})`}
                                      disabled={editing}
                                      onClick={(e) => {
                                        e.currentTarget.closest("details")?.removeAttribute("open");
                                        onMove(v.id, i, o.id);
                                      }}
                                    >
                                      → {tripLabel(o.id)} ({formatKg(o.loadKg)})
                                    </button>
                                  ))}
                              </div>
                            </details>
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 pl-[74px]">
                        <span className="flex flex-wrap items-center gap-1.5 text-sub">
                          {approved ? (
                            st.timeWindow && (st.timeWindow.from != null || st.timeWindow.to != null) && (
                              <span className={t.late[i] > 0 ? badge.blocked : badge.info}>
                                희망 {windowLabel(st.timeWindow)}
                                {t.late[i] > 0 && ` · ${t.late[i]}분 늦음`}
                              </span>
                            )
                          ) : (
                            <TimeWindowPicker
                              name={st.apartment}
                              value={st.timeWindow}
                              source={st.windowSource}
                              sheetValue={st.sheetWindow}
                              onChange={(w) => onWindowChange(s.stopId, w)}
                              freeLabel="+ 희망 시간"
                              lateMin={t.late[i]}
                            />
                          )}
                          {t.wait[i] > WAIT_SHOW_MIN && <span className="ml-1 text-[#8a5a00]">{t.wait[i]}분 대기</span>}
                        </span>
                      </div>
                      {t.rest?.afterStop === i && (
                        <div className="mt-1 ml-[74px] rounded bg-canvas px-2 py-0.5 text-sub text-muted tabular-nums">
                          <b className="text-ink">휴식</b> {fromMinutes(t.rest.from)}~{fromMinutes(t.rest.to)} ({durLabel(t.rest.to - t.rest.from)}) · 여기 하차 뒤
                          {note && <span className="ml-1 font-semibold text-[#b54708]">· {note}</span>}
                        </div>
                      )}
                      {flag && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-[74px]">
                          <span className={badge.blocked}>일정 바뀜 · {flag}</span>
                          <button type="button" className={btn.small} disabled={editing} onClick={() => onPullOut?.(s.stopId)}>
                            운행에서 빼기
                          </button>
                          <button type="button" className={btn.small} onClick={() => onKeepFlag?.(s.stopId)}>
                            그대로 두기
                          </button>
                        </div>
                      )}
                      {isOpen && (
                        <div className="mt-0.5 pl-[74px] text-sub text-faint">
                          하차 {st.unloadMin}분 · {st.unloadMethod || "하차 방식 미정"}
                          {s.pieceKg < st.weightKg && ` · 전체 ${formatKg(st.weightKg)} 중 나눠 실음`}
                          {" · "}앞에서 {km(v.legs[i]?.distanceM ?? 0)} {dur(v.legs[i]?.durationMin ?? 0)}
                        </div>
                      )}
                    </li>
                  );
                })}
                {!approved && (() => {
                  const cands = candidatesFor(v);
                  return cands.length > 0 ? (
                    <li className="border-t border-line-soft px-1 pt-1.5">
                      <select
                        className="w-full cursor-pointer rounded border border-transparent bg-transparent px-1 py-1 text-body font-semibold text-brand-navy hover:border-line"
                        value=""
                        disabled={editing}
                        onChange={(e) => e.target.value && onAddStop(v.id, e.target.value)}
                        aria-label={`${tripLabel(v.id)}에 대기 목록 아파트 넣기`}
                      >
                        <option value="">+ 아파트 넣기</option>
                        {cands.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.apartment} · {formatKg(s.weightKg)}
                          </option>
                        ))}
                      </select>
                    </li>
                  ) : null;
                })()}
                <li className="flex items-center gap-2 border-t border-line-soft px-1 pt-1.5 text-sub text-muted tabular-nums">
                  <span className="w-[38px] shrink-0">{fromMinutes(home ? endAt : t.back)}</span>
                  <span className="w-5 shrink-0 text-center">{home ? "" : "↩"}</span>
                  {home ? "배송 끝 · 퇴근" : `${v.end?.name ?? "창고"} ${v.end && v.depot && v.end.id !== v.depot.id ? "도착" : "복귀"}`}
                  {sc?.afterRest && !home && (
                    <span>
                      · <b className="text-ink">휴식</b> {fromMinutes(sc.afterRest.from)}~{fromMinutes(sc.afterRest.to)} (창고)
                    </span>
                  )}
                </li>
              </ol>
            </article>
          );
        })}
      </div>
      </div>
    </div>
  );
}
