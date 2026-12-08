"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { fromMinutes, REST_RANGE, toMinutes, type Rest } from "../_lib/dispatch";
import { goesHome, tonLabel, workEndOf, type Driver } from "../_lib/fleet";
import { driverWarnings, EMPLOYMENT_LABEL, vehicleLine } from "../_lib/drivers";
import type { Plan } from "../_lib/plan";
import { REGION_BY_ID } from "../_lib/regions";
import { restNote } from "../_lib/rest-note";
import { areaLabel } from "../_lib/address";

/** 휴식 길이 보기 (분). 그 밖은 [직접 입력] */
const REST_PRESETS = [30, 60, 90];
import { formatKg } from "../_lib/stops";
import type { Stop } from "../_lib/types";
import { badge, btn, DEPART_OPTIONS, END_OPTIONS, input, sectionTitle } from "./ui";

const isContract = (d: Driver) => d.employment === "contract";

/** 기사 정보(휴대폰·차량번호·차 크기·위치 동의) 고치는 곳. 새 탭으로 열어 올린 엑셀이 사라지지 않게 한다 */
const DRIVER_ADMIN = "/quote/delivery/ops#drivers";

const th = "border border-line px-2 py-1.5 font-semibold text-muted";
const td = "border border-line px-2 py-1.5";
/** 근교 묶기로 고를 수 있는 거리 (km). 회의: 근교 3~15km */
const SPAN_OPTIONS = [3, 5, 10, 15];

/**
 * 배차 계획: 오늘 배송 합계(권역은 보기용) → 추천 → 기사·규칙 조정 → [이 계획으로 배차]
 */
/** 기사 칸 글자: "정직원 · 기사 1" (구분은 운영 관리 > 기사 관리에서 정한다) */
const driverLabel = (d: Driver) => `${d.employment ? EMPLOYMENT_LABEL[d.employment] : "구분 미정"} · ${d.name}`;

export function PlanView({
  plan,
  stopById,
  dateLabel,
  departTime,
  onDepartTime,
  drivers,
  onDriversChange,
  onAutoFit,
  maxStops,
  onMaxStops,
  maxSpanKm,
  onMaxSpanKm,
  tripsPerTruck,
  onTripsPerTruck,
  tripsOf,
  onTripsOf,
  depots,
  depotIds,
  onDepotIds,
  homeId,
  onHomeId,
  reloadMin,
  onReloadMin,
  rest,
  onRest,
  endTime,
  onEndTime,
  onRun,
  running,
  distanceNote,
  routeLoading,
  routeQuota,
}: {
  plan: Plan;
  /** TMAP 화물차 실제 경로를 받는 중이면 진행 문구 */
  routeLoading?: string | null;
  /** TMAP 사용량이 떨어져 다른 길로 받은 운행이 있음 */
  routeQuota?: boolean;
  stopById: Record<string, Stop>;
  dateLabel: string;
  departTime: string;
  onDepartTime: (t: string) => void;
  drivers: Driver[];
  onDriversChange: (d: Driver[]) => void;
  /** 추천 인원에 다시 자동으로 맞추기 */
  onAutoFit: () => void;
  /** 한 번 운행에 최대 방문 수. 0 = 제한 없음 */
  maxStops: number;
  onMaxStops: (n: number) => void;
  /** 한 차에 싣는 아파트끼리 최대 거리(km, 도로 거리표가 있으면 도로). 3~15 */
  maxSpanKm: number;
  onMaxSpanKm: (n: number) => void;
  tripsPerTruck: number;
  onTripsPerTruck: (n: number) => void;
  /** 그날만 기사마다 따로 정한 하루 최대 운행 (기사 id → 수) */
  tripsOf: Record<string, number>;
  /** null = 기본(설정 줄 값)으로 */
  onTripsOf: (id: string, n: number | null) => void;
  /** 출발지(창고) 목록 (운영 관리 → 창고). 비어 있으면 출발지 칸을 안 보인다 */
  depots: { id: string; name: string; isDefault: boolean }[];
  /** 운행 번호별 출발지 (0번 = 1번째 운행) */
  depotIds: string[];
  onDepotIds: (ids: string[]) => void;
  /** 정직원 마지막 복귀 장소 (빈 값 = 1번째 출발지) */
  homeId: string;
  onHomeId: (id: string) => void;
  reloadMin: number;
  onReloadMin: (n: number) => void;
  /** 기사 휴식 (점심 포함, 하루 한 번). null = 안 함 */
  rest: Rest | null;
  onRest: (r: Rest | null) => void;
  endTime: string;
  onEndTime: (t: string) => void;
  onRun: () => void;
  running: string | null;
  /** 합계 제목 오른쪽에 붙는 거리 기준 안내 (도로 거리 / 임시) */
  distanceNote?: React.ReactNode;
}) {
  // 확정 운행이 있는 기사: 계획에서 못 바꾼다 (잠금). 고치려면 [확정 목록]에서 확정 취소
  const lockedOf = (id: string) => plan.locked[id];
  const lockedN = Object.values(plan.locked).reduce((n, g) => n + g.trips.length, 0);
  const active = drivers.filter((d) => d.active || lockedOf(d.id));
  const rec = plan.recommend;
  const pv = plan.preview;
  const tripById = Object.fromEntries(plan.trips.map((t) => [t.id, t]));
  // 노선이 실제로 가는 지역 (예: 시흥·남동)
  const areaOfTrip = (t: { stops: { stopId: string }[]; regionId: string }) =>
    areaLabel(t.stops.map((x) => stopById[x.stopId]?.address ?? "")) || (REGION_BY_ID[t.regionId]?.name ?? "");
  const soloStops = new Set(plan.trips.filter((t) => t.solo).flatMap((t) => t.stops.map((x) => x.stopId)));
  const assignedKg = plan.trips.filter((t) => pv.byTrip[t.id]).reduce((s, t) => s + t.loadKg, 0);
  const leftStops = new Set(pv.unassigned.flatMap((u) => tripById[u.tripId]?.stops.map((s) => s.stopId) ?? []));
  const fix = plan.fix;
  const fixIds = new Set(fix?.turnOn.map((d) => d.id) ?? []);
  // "5톤 기사 1명" · "5톤 1명 · 4.5톤 1명" (켜면 되는 기사 톤수 + 그래도 모자란 5톤)
  const needLabel = (() => {
    const n = new Map<number, number>();
    for (const d of fix?.turnOn ?? []) n.set(d.capacityKg, (n.get(d.capacityKg) ?? 0) + 1);
    if (fix?.short) n.set(5000, (n.get(5000) ?? 0) + fix.short);
    const parts = [...n.entries()].sort((a, b) => b[0] - a[0]).map(([kg, c]) => `${tonLabel(kg)} ${c}명`);
    return parts.length === 1 ? parts[0].replace(" ", " 기사 ") : parts.join(" · ");
  })();
  const busy = pv.trucks.filter((k) => k.trips.length > 0);
  // 일 끝: 정직원은 창고 도착, 용달은 마지막 하차 끝 (귀가)
  const backs = [...busy.map(workEndOf), ...Object.values(plan.locked).map((g) => g.back)];
  const lastBack = backs.length ? Math.max(...backs) : null;
  const LOCK_TIP = "확정한 운행이라 계획에서 못 바꿔요. 고치려면 [확정 목록]에서 [확정 취소]";
  // 확정 운행: 동네 · 시각 (오늘 일 칸 앞쪽, 회색)
  const lockedDay = (id: string) => {
    const g = lockedOf(id);
    if (!g) return null;
    const tip: string[] = [];
    const names = g.trips.map((v) => {
      const x = g.sched[v.id];
      const region = areaOfTrip(v);
      const back = plan.timesOf(v, x?.start ?? departMin).back;
      tip.push(`${v.tripNo}번째 운행 (확정) ${fromMinutes(x?.start ?? departMin)}~${fromMinutes(back)} ${region}: ${v.stops.map((s) => stopById[s.stopId]?.apartment ?? s.stopId).join(", ")}`);
      return region;
    });
    return { names, tip, kg: g.trips.reduce((n, v) => n + v.loadKg, 0), back: g.back };
  };
  // 못 가는 이유 한 줄: 작은 차엔 못 싣는 노선 + 나머지 이유
  const whyLeft = (() => {
    const out: string[] = [];
    for (const u of pv.unassigned) {
      const t = tripById[u.tripId];
      if (!t) continue;
      const small = active.filter((d) => d.capacityKg < t.loadKg);
      const label = t.stops.map((x) => stopById[x.stopId]?.apartment ?? x.stopId).join(", ");
      out.push(small.length ? `${label}: ${small.map((d) => `${d.name}(${tonLabel(d.capacityKg)})`).join(", ")} 차엔 못 싣고, 다른 기사는 ${u.reason}` : `${label}: ${u.reason}`);
    }
    return out.slice(0, 3).join(" · ") + (out.length > 3 ? ` 외 운행 ${out.length - 3}개` : "");
  })();
  // 기사 하루: 노선 지역을 가는 순서대로, 사이에 상차(창고에서 쉬면 상차·휴식). 마우스를 올리면 시각과 아파트.
  // 출발 시각·쉬는 자리는 배정 때 정한 하루 일정(truck.day)을 그대로 쓴다
  const departMin = toMinutes(departTime);
  const dayOf = (truck: (typeof pv.trucks)[number]) => {
    const parts: { name: string; restIn: boolean; gap: string | null; solo: boolean }[] = [];
    const tip: string[] = [];
    const d = truck.day;
    let at = departMin;
    // 확정 운행 자리('확정-1' 등)는 빼고 이번에 짠 운행만 (truck.day 도 새 운행 기준)
    const ids = truck.trips.filter((id) => tripById[id]);
    ids.forEach((id, i) => {
      const t = tripById[id];
      const start = d?.starts[i] ?? at;
      const tm = d?.tls[i] ?? plan.timesOf(t, start);
      const names = t.stops.map((x) => stopById[x.stopId]?.apartment ?? x.stopId);
      // 실제 가는 동네 (주소의 구, 없으면 시·군). 들어간 곳을 다
      const region = areaOfTrip(t);
      const depot = d?.rest && d.rest.trip === i && d.rest.afterStop === null && i > 0 ? d.rest : null;
      if (i > 0) {
        const back = d?.tls[i - 1]?.back ?? at - reloadMin;
        tip.push(`${depot ? "상차·휴식" : "상차"} ${fromMinutes(back)}~${fromMinutes(start)}`);
      }
      tip.push(`${i + 1}번째 운행 ${fromMinutes(start)}~${fromMinutes(tm.back)} ${t.solo ? "[지하·독차] " : ""}${region}: ${names.join(", ")}`);
      if (tm.rest) tip.push(`   휴식 ${fromMinutes(tm.rest.from)}~${fromMinutes(tm.rest.to)} (${names[tm.rest.afterStop] ?? ""} 하차 뒤)`);
      if (parts.length) parts[parts.length - 1].gap = depot ? "상차·휴식" : "상차";
      parts.push({ name: region, restIn: !!tm.rest, gap: null, solo: !!t.solo });
      at = tm.back + reloadMin;
    });
    // 점심이 휴식 범위 밖으로 밀렸으면 언제·왜 (예: 점심 14:20 (B아파트 12:30 약속 먼저))
    const note = restNote(d?.rest?.from, d?.issue, rest, (trip, stop) => {
      const st = stopById[tripById[ids[trip]]?.stops[stop]?.stopId ?? ""];
      return st && { apt: st.apartment, window: st.timeWindow };
    });
    if (note) tip.push(note);
    return { parts, tip: tip.join("\n"), note };
  };
  const update = (id: string, patch: Partial<Driver>) => onDriversChange(drivers.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  // 이 줄의 기사를 다른 기사로 바꾼다: 두 기사의 자리와 '오늘' 켜짐을 맞바꾼다 (톤수·방면은 기사 것을 따라감)
  // 못 가는 곳이 있으면 [이 계획으로 배차] 전에 경고창을 띄운다
  const [warnOpen, setWarnOpen] = useState(false);
  // 휴식 직접 입력: 고른 적이 있거나, 저장된 값이 보기에 없는 값이면 칸을 보인다
  const [restCustomOn, setRestCustomOn] = useState(false);
  const restCustom = restCustomOn || (!!rest && !REST_PRESETS.includes(rest.len));
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!warnOpen) return;
    backRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setWarnOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [warnOpen]);
  const leftList = pv.unassigned.map((u) => {
    const t = tripById[u.tripId];
    return { reason: u.reason, region: t ? areaOfTrip(t) : "", kg: t?.loadKg ?? 0, names: t ? t.stops.map((x) => stopById[x.stopId]?.apartment ?? x.stopId) : [] };
  });
  const runOrWarn = () => (pv.unassigned.length > 0 ? setWarnOpen(true) : onRun());

  return (
    <div className="flex flex-col gap-4">
      {/* ③ 오늘 배송 합계. 권역은 보기용 (묶는 건 가까운 곳끼리) */}
      <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
        <h2 className={sectionTitle}>
          {dateLabel} 배송 합계
          <span className={badge.info}>
            {plan.rows.reduce((s, r) => s + r.count, 0)}곳 · {formatKg(plan.totalKg)}
          </span>
          {distanceNote && <span className="ml-auto flex items-center gap-2 text-[12px] font-normal text-muted">{distanceNote}</span>}
        </h2>
        <p className="mb-2 text-[12.5px] text-muted">
          지역은 보기용이에요. 한 차에는 지역과 상관없이 <b className="text-ink">가까운 곳끼리 ({maxSpanKm}km 안)</b> 차 톤수까지 싣고, 지하는 혼자 갑니다(독차).
        </p>
        <div className="flex flex-wrap gap-1.5 text-[13px]">
          {plan.rows.map((r) => (
            <span key={r.regionId || "none"} className="inline-flex items-center gap-1.5 rounded border border-line px-2 py-1">
              <span className="size-2 rounded-full" style={{ background: r.color }} />
              <b>{r.name}</b> {r.count}곳 · {formatKg(r.kg)}
              {r.urgent > 0 && <span className="text-[#b42318]">· 긴급 {r.urgent}</span>}
            </span>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-muted">
          5톤 차로 짜면 운행 <b className="text-ink">{rec.trips}개</b>
        </p>
        {/* 지하·독차: 따로 상자 (혼자 가는 운행이라 기사·차가 더 든다) */}
        {soloStops.size > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#f5b48a] bg-[#fff4ed] px-3 py-2 text-[13px]">
            <span className={badge.solo}>지하 · 독차</span>
            <b className="text-[#9a3412]">{soloStops.size}곳 · 혼자 가는 운행</b>
            <span className="text-[12.5px] text-[#9a3412]">{[...soloStops].map((id) => stopById[id]?.apartment ?? id).join(", ")}</span>
          </div>
        )}
      </section>

      {/* ④ 추천 + 조정 */}
      <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
        <h2 className={sectionTitle}>오늘 필요한 기사</h2>
        {fix ? (
          // 지금 켠 기사로는 다 못 가거나 약속에 늦음: 몇 톤 기사가 몇 명 더 필요한지 + 이유. 누구를 켤지는 아래 표에서 담당자가 고른다
          // 순서: 꺼진 정직원 켜기 → 용달 부르기. 기사를 늘려도 늦는 곳은 배차 결과에서 빨갛게 보이고 담당자가 정한다
          <div className="mb-4 flex flex-col gap-0.5 rounded-lg border-2 border-[#f3b4b4] bg-[#fdecec] px-4 py-3 text-[14px] text-[#8f1d1d]">
            <span>
              지금 기사 {active.length}명으로는{" "}
              {leftStops.size > 0 ? <b>{leftStops.size}곳 못 갑니다</b> : <b>약속에 늦는 운행 {fix.late}개</b>}
              {needLabel && (
                <>
                  {" "}
                  → <b className="text-[16px]">{needLabel} 더 필요</b>
                </>
              )}
              {fix.turnOn.length > 0 && <span className="text-[12.5px]"> · 아래 표에 &lsquo;켜면 해결&rsquo; 표시한 기사를 켜세요{fix.turnOn.some(isContract) ? " (용달은 연락해 보고)" : ""}</span>}
              {fix.short > 0 && <span className="text-[12.5px]"> · 켤 정직원이 없으면 용달 {fix.short}명 부르기</span>}
            </span>
            {whyLeft && <span className="text-[12.5px]">{whyLeft}</span>}
            {fix.stillLate > 0 && (
              <span className="text-[12.5px]">
                기사를 늘려도 약속에 늦는 운행 {fix.stillLate}개 (너무 멀거나 약속이 빠듯함) · 배차 결과에서 빨갛게 보이니 보낼지 다른 날로 할지 정하세요
              </span>
            )}
          </div>
        ) : (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border-2 border-brand-sky bg-brand-sky-pale px-4 py-3">
            <span className="text-[14px]">
              지금 기사 <b className="text-[17px] text-brand-navy">{active.length}명</b>으로 {endTime}까지 다 돕니다
              {lastBack != null && (
                <span className="ml-2 text-[12.5px] text-muted">
                  (운행 {plan.trips.length}개{lockedN ? ` + 확정 ${lockedN}개` : ""} · 가장 늦게 끝남 {fromMinutes(lastBack)})
                </span>
              )}
            </span>
            {plan.fewer != null && (
              <button type="button" className={`${btn.secondary} ml-auto`} onClick={onAutoFit} title="오늘 최대·톤수·복귀 마감·약속까지 보고, 이 수로 줄여도 다 도는지 확인한 값입니다">
                {plan.fewer}명으로도 됨 · 맞추기
              </button>
            )}
          </div>
        )}

        <div className="mb-4 flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            첫 운행 출발
            <select className={input} value={departTime} onChange={(e) => onDepartTime(e.target.value)}>
              {DEPART_OPTIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            한 번 운행에 최대 방문
            <select className={input} value={maxStops} onChange={(e) => onMaxStops(Number(e.target.value))} title="제한 없음이면 차 톤수와 복귀 마감으로만 정합니다">
              <option value={0}>제한 없음</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}곳
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted" title="한 차에 싣는 아파트끼리 서로 모두 이 도로 거리 안이어야 묶습니다 (지역과 상관없이, 루티의 근교 묶기)">
            근교 묶기 (아파트끼리)
            <select className={input} value={maxSpanKm} onChange={(e) => onMaxSpanKm(Number(e.target.value))}>
              {SPAN_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}km 이내
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            기사 1명 하루 최대
            <select className={input} value={tripsPerTruck} onChange={(e) => onTripsPerTruck(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}번
                </option>
              ))}
            </select>
          </label>
          {/* 출발지 여러 곳: 운행 번호마다 싣는 창고, 정직원 마지막 복귀 장소 (운영 관리 → 창고) */}
          {depots.length > 0 &&
            Array.from({ length: Math.min(3, Math.max(1, tripsPerTruck)) }, (_, i) => (
              <label key={i} className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
                {i + 1}번째 출발지
                <select
                  className={input}
                  value={depotIds[i] ?? ""}
                  onChange={(e) => {
                    const next = depotIds.slice();
                    next[i] = e.target.value;
                    onDepotIds(next.map((x) => x ?? ""));
                  }}
                >
                  <option value="">{i === 0 ? `기본 (${(depots.find((d) => d.isDefault) ?? depots[0]).name})` : "앞과 같음"}</option>
                  {depots.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          {depots.length > 0 && (
            <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted" title="정직원 기사님이 마지막 운행 뒤 돌아가는 곳 (용달은 귀가)">
              복귀 장소
              <select className={input} value={homeId} onChange={(e) => onHomeId(e.target.value)}>
                <option value="">1번째 출발지와 같음</option>
                {depots.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            운행 사이 상차
            <select className={input} value={reloadMin} onChange={(e) => onReloadMin(Number(e.target.value))}>
              {[0, 10, 20, 30, 40, 50, 60, 90].map((n) => (
                <option key={n} value={n}>
                  {n}분
                </option>
              ))}
            </select>
          </label>
          <label
            className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted"
            title="점심 포함 하루 한 번. 희망 시간에 지장 없는 곳(하차를 마친 때 또는 창고에서 다시 실을 때) 중 12시에 가장 가까운 때 쉽니다. 11~14시를 벗어나면 이유를 주황 글씨로 적습니다"
          >
            기사님 휴식시간
            <span className="flex items-center gap-1.5">
              <select
                className={input}
                value={restCustom ? "custom" : rest ? String(rest.len) : "off"}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "custom") {
                    setRestCustomOn(true);
                    if (!rest) onRest({ ...REST_RANGE, len: 60 });
                    return;
                  }
                  setRestCustomOn(false);
                  onRest(v === "off" ? null : { ...REST_RANGE, len: Number(v) });
                }}
              >
                {REST_PRESETS.map((len) => (
                  <option key={len} value={len}>
                    {len % 60 ? (len > 60 ? `${Math.floor(len / 60)}시간 ${len % 60}분` : `${len}분`) : `${len / 60}시간`}
                  </option>
                ))}
                <option value="custom">직접 입력</option>
                <option value="off">안 함</option>
              </select>
              {restCustom && rest && (
                <span className="flex items-center gap-1 text-ink">
                  <input
                    type="number"
                    min={5}
                    max={180}
                    step={5}
                    className={`${input} w-[76px]`}
                    defaultValue={rest.len}
                    aria-label="휴식 분"
                    onBlur={(e) => {
                      const n = Math.round(Number(e.target.value));
                      const len = Number.isFinite(n) ? Math.min(180, Math.max(5, n)) : rest.len;
                      e.target.value = String(len);
                      if (len !== rest.len) onRest({ ...REST_RANGE, len });
                    }}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  />
                  분
                </span>
              )}
            </span>
          </label>
          <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-muted">
            복귀 마감
            <select className={input} value={endTime} onChange={(e) => onEndTime(e.target.value)}>
              {END_OPTIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>

        {lockedN > 0 && (
          <p className="mb-3 text-[12.5px] text-muted" title={LOCK_TIP}>
            🔒 확정한 운행 {lockedN}개는 그대로예요. 위 설정은 확정 안 한 운행에만 적용돼요.
          </p>
        )}
        <h3 className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-ink">
          오늘 나오는 기사
          <a href={DRIVER_ADMIN} target="_blank" rel="noopener" className={`${btn.secondary} ml-auto`} title="운영 관리의 기사 관리가 새 탭으로 열립니다. 저장하고 이 탭으로 돌아오면 바로 반영됩니다.">
            기사 정보 수정 (휴대폰·차량번호·차 크기) ↗
          </a>
        </h3>
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="bg-canvas text-left">
              <th className={`${th} w-[70px] text-center`}>오늘</th>
              <th className={th} title="정직원·용달은 운영 관리 > 기사 관리에서 정합니다. 정직원은 추천 인원에 맞춰 저절로 켜지고, 용달은 연락해 본 뒤 직접 켭니다">
                기사
              </th>
              <th className={`${th} w-[90px]`}>차 톤수</th>
              <th className={`${th} w-[180px]`} title="운행마다 실은 양 (🔒 = 확정한 운행)">
                실린 양
              </th>
              <th className={`${th} w-[130px]`} title="오늘 실은 양 합계 / 운행마다 차 톤수에서 남는 양의 합">
                합계 · 남는 양
              </th>
              <th className={`${th} w-[110px]`} title="이 기사만 오늘 몇 번까지 도는지. 줄이면 남는 운행은 다른 기사에게 갑니다 (오늘만, 다른 날짜는 기본)">
                오늘 최대
              </th>
              <th
                className={th}
                title={
                  plan.realReady
                    ? "운행마다 TMAP 화물차 경로로 받은 실제 길 시간. [이 계획으로 배차]도 같은 값을 씁니다"
                    : "실제 길 시간을 받기 전이라 도로 거리 ÷ 평균 속도로 어림한 값"
                }
              >
                오늘 일{" "}
                {plan.realReady ? (
                  <span className="font-normal text-muted">(실제 길 시간)</span>
                ) : (
                  <span className="font-normal text-[#b54708]">({routeLoading ?? "어림"})</span>
                )}
                {routeQuota && (
                  <span className="font-normal text-[#b54708]" title="TMAP 오늘 사용량이 다 떨어진 길찾기가 있어, 일부 운행은 남은 다른 TMAP 길찾기(순서 고정 · 화물차 기본 길 · 승용차 길)로 계산했습니다">
                    {" "}· TMAP 사용량 부족, 일부 다른 길
                  </span>
                )}
              </th>
            </tr>
          </thead>
          <tbody>
            {drivers.map((d) => {
              const truck = pv.trucks.find((k) => k.id === d.id);
              const lk = lockedDay(d.id);
              const on = d.active || !!lk;
              const newTrips = truck?.trips.filter((id) => tripById[id]).length ?? 0;
              return (
                <tr key={d.id} className={lk ? "bg-[#f4f5f7]" : d.active ? "" : fixIds.has(d.id) ? "bg-[#fff8e6]" : "text-faint"} title={lk ? LOCK_TIP : undefined}>
                  <td className={`${td} text-center`}>
                    <input
                      type="checkbox"
                      className="size-4 cursor-pointer accent-brand-navy disabled:cursor-not-allowed disabled:opacity-50"
                      checked={on}
                      disabled={!!lk}
                      onChange={(e) => update(d.id, { active: e.target.checked })}
                      aria-label={`${d.name} 오늘 배차`}
                    />
                  </td>
                  <td className={td}>
                    {/* 기사 정보는 기사 관리에서만 바꾼다 (여기서 바꾸면 기사 정보 자체가 바뀜). 여기서는 오늘 나오는지만 */}
                    {/* 이름 길이와 상관없이 🔒 표시가 줄마다 같은 자리(칸 오른쪽 끝)에 */}
                    <span className="flex items-center gap-1.5">
                      <span className="font-semibold" title={[d.vehicleNo, vehicleLine(d)].filter(Boolean).join(" · ") || undefined}>
                        {driverLabel(d)}
                      </span>
                      {lk && (
                        <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded bg-[#e4e7ec] px-1.5 py-0.5 text-[11px] font-bold text-[#475467]" title={LOCK_TIP}>
                          🔒 확정 운행 {lockedOf(d.id)!.trips.length}번
                        </span>
                      )}
                    </span>
                    {!on && fixIds.has(d.id) && <span className={`${badge.differ} ml-1.5`}>켜면 해결</span>}
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11.5px] text-muted empty:hidden">
                      {on &&
                        driverWarnings(d).map((w) => (
                          <a key={w} href={DRIVER_ADMIN} target="_blank" rel="noopener" className={`${badge.differ} hover:underline`} title="기사 정보 수정 (새 탭)">
                            {w} → 입력
                          </a>
                        ))}
                    </div>
                  </td>
                  <td className={td}>
                    {tonLabel(d.capacityKg)}
                  </td>
                  {/* 운행마다 실린 양 · 합계 · 남는 양 (차 톤수 기준) */}
                  {(() => {
                    const loads = [
                      ...(lockedOf(d.id)?.trips ?? []).map((v) => ({ kg: v.loadKg, locked: true })),
                      ...(truck?.trips ?? []).filter((id) => tripById[id]).map((id) => ({ kg: tripById[id].loadKg, locked: false })),
                    ];
                    if (!on || loads.length === 0)
                      return (
                        <>
                          <td className={`${td} text-muted`}>-</td>
                          <td className={`${td} text-muted`}>-</td>
                        </>
                      );
                    const sum = loads.reduce((n, x) => n + x.kg, 0);
                    const left = loads.reduce((n, x) => n + Math.max(0, d.capacityKg - x.kg), 0);
                    return (
                      <>
                        <td className={`${td} text-[12.5px] tabular-nums`}>
                          {loads.map((x, i) => (
                            <span key={i} className={x.locked ? "text-muted" : ""}>
                              {i > 0 && " · "}
                              {x.locked && "🔒"}
                              {i + 1}번째 {tonLabel(x.kg)}
                            </span>
                          ))}
                        </td>
                        <td className={`${td} text-[12.5px] tabular-nums`}>
                          <b>{tonLabel(sum)}</b> · 남는 {tonLabel(left)}
                        </td>
                      </>
                    );
                  })()}
                  <td className={td}>
                    <select
                      className={`${input} h-8 px-1.5 text-[12.5px] ${tripsOf[d.id] != null ? "font-bold text-brand-navy" : ""}`}
                      value={tripsOf[d.id] ?? ""}
                      disabled={!on}
                      onChange={(e) => onTripsOf(d.id, e.target.value ? Number(e.target.value) : null)}
                      aria-label={`${d.name} 오늘 최대 운행`}
                    >
                      <option value="">기본 ({tripsPerTruck}번)</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n} disabled={n < (lockedOf(d.id)?.trips.length ?? 0)}>
                          {n}번
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={`${td} text-[12.5px]`}>
                    {!on ? (
                      d.employment === "contract" ? (
                        "쉼 · 필요하면 연락"
                      ) : (
                        "쉼"
                      )
                    ) : lk && !newTrips ? (
                      // 확정 운행만 (회색 · 잠금)
                      <span className="text-muted" title={lk.tip.join("\n")}>
                        🔒 {lk.names.map((n, i) => (
                          <Fragment key={i}>
                            {i > 0 && <span className="mx-1 text-[11.5px]">→상차→</span>}
                            <span className="font-semibold">{n}</span>
                          </Fragment>
                        ))}{" "}
                        · {tonLabel(lk.kg)} · 복귀 {fromMinutes(lk.back)}
                      </span>
                    ) : truck && newTrips > 0 ? (
                      <span title={[...(lk?.tip ?? []), dayOf(truck).tip].join("\n")}>
                        {lk && (
                          <span className="text-muted">
                            🔒 {lk.names.map((n, i) => (
                              <Fragment key={i}>
                                {i > 0 && <span className="mx-1 text-[11.5px]">→상차→</span>}
                                <span className="font-semibold">{n}</span>
                              </Fragment>
                            ))}
                            <span className="mx-1 text-[11.5px]">→상차→</span>
                          </span>
                        )}
                        {dayOf(truck).parts.map((p, i) => (
                          <Fragment key={i}>
                            <span className="font-semibold text-ink">{p.name}</span>
                            {p.solo && <span className={`${badge.solo} ml-1`}>독차</span>}
                            {p.restIn && <span className="text-[11.5px] text-muted">(휴식)</span>}
                            {p.gap && <span className="mx-1 text-[11.5px] text-muted">→{p.gap}→</span>}
                          </Fragment>
                        ))}{" "}
                        · {tonLabel(truck.trips.reduce((n, id) => n + (tripById[id]?.loadKg ?? 0), 0) + (lk?.kg ?? 0))} ·{" "}
                        <span className={workEndOf(truck) > toMinutes(endTime) ? "font-bold text-[#b42318]" : ""}>
                          {goesHome(truck) ? `배송 끝 ${fromMinutes(workEndOf(truck))} · 귀가` : `복귀 ${fromMinutes(truck.endMin)}`}
                          {workEndOf(truck) > toMinutes(endTime) ? ` (마감 ${endTime} 넘음)` : ""}
                        </span>
                        {dayOf(truck).note && <span className="ml-1.5 font-semibold text-[#b54708]">· {dayOf(truck).note}</span>}
                      </span>
                    ) : (
                      "배정 없음"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <a href={DRIVER_ADMIN} target="_blank" rel="noopener" className={`${btn.small} mt-2 inline-block`} title="새 기사(처음 오는 용달 포함)는 기사 관리에서 연락처·차량과 함께 넣습니다">
          + 기사 추가 (기사 관리) ↗
        </a>

        {/* 미리보기 결과 */}
        <div
          className={`mt-4 rounded-lg border px-4 py-3 text-[13.5px] ${
            !pv.unassigned.length ? "border-[#b7e4c7] bg-[#eefaf2] text-[#1e5a32]" : fix ? "border-line bg-[#f7f8fa] text-ink" : "border-[#f3b4b4] bg-[#fdecec] text-[#8f1d1d]"
          }`}
        >
          오늘 기사 <b>{active.length}명</b>으로 운행 <b>{plan.trips.length - pv.unassigned.length}/{plan.trips.length}개</b> ·{" "}
          <b>{formatKg(assignedKg)}</b> 배차 가능{lockedN > 0 && <span className="text-muted"> (🔒 확정 운행 {lockedN}번은 그대로)</span>}
          {pv.unassigned.length > 0 ? (
            <>
              {" "}
              · <b>{leftStops.size}곳</b> 못 감{fix && <span className="text-muted"> (위 참고)</span>}
              {!fix && <ul className="mt-1.5 flex flex-col gap-0.5 text-[12.5px]">
                {pv.unassigned.slice(0, 8).map((u) => {
                  const t = tripById[u.tripId];
                  return (
                    <li key={u.tripId}>
                      <span className={badge.blocked}>{u.reason}</span> {areaOfTrip(t)} · {tonLabel(t.loadKg)} ·{" "}
                      {t.stops.map((s) => stopById[s.stopId]?.apartment).join(", ")}
                    </li>
                  );
                })}
                {pv.unassigned.length > 8 && <li>… 외 운행 {pv.unassigned.length - 8}개</li>}
              </ul>}
            </>
          ) : (
            <> · 모두 보냄</>
          )}
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button type="button" className={`${btn.primary} ml-auto`} disabled={plan.trips.length === 0 || active.length === 0 || !!running} onClick={runOrWarn}>
            {running ?? `이 계획으로 배차 (기사 ${active.length}명 · 운행 ${plan.trips.length - pv.unassigned.length}개)`}
          </button>
        </div>

        {warnOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setWarnOpen(false)}>
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="warn-title"
              className="w-full max-w-[520px] rounded-xl bg-white p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 id="warn-title" className="flex items-center gap-2 text-[17px] font-extrabold text-[#8f1d1d]">
                <span aria-hidden>⚠</span> 못 가는 곳이 {leftStops.size}곳 있습니다
              </h3>
              <p className="mt-2 text-[13.5px] text-ink">
                기사 {active.length}명으로 못 보내는 운행 {pv.unassigned.length}개 → 이대로 배차하면 <b>추가 기사</b>에게 배정
              </p>
              <ul className="mt-3 max-h-[220px] space-y-1.5 overflow-y-auto rounded-lg bg-[#fdecec] px-4 py-3 text-[13px] text-[#8f1d1d]">
                {leftList.map((l, i) => (
                  <li key={i}>
                    <span className={badge.blocked}>{l.reason}</span> {l.region} · {tonLabel(l.kg)} · {l.names.join(", ")}
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex justify-end gap-2">
                <button ref={backRef} type="button" className={btn.primary} onClick={() => setWarnOpen(false)}>
                  돌아가서 조정하기
                </button>
                <button
                  type="button"
                  className={btn.secondary}
                  onClick={() => {
                    setWarnOpen(false);
                    onRun();
                  }}
                >
                  추가 기사로 배차
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
