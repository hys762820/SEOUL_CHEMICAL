"use client";

import { DIALOG_OVERLAY, DIALOG_PANEL, DIALOG_PAD, DIALOG_TITLE } from "@/lib/shared/dialog-style";
import { LineDepotsTable } from "./line-depots-table";
import type { LineAuto, LineDepots } from "../_lib/line-depots";
import { Fragment, useEffect, useRef, useState } from "react";
import { fromMinutes, isBigTruck, MAX_SPAN_KM, MIN_SPAN_KM, REST_RANGE, soloOfTrip, toMinutes, type Rest } from "../_lib/dispatch";
import { tonLabel, workEndOf, type Driver } from "../_lib/fleet";
import { driverLabel, driverWarnings, vehicleLine } from "../_lib/drivers";
import type { Plan } from "../_lib/plan";
import { REGION_BY_ID } from "../_lib/regions";
import { restNote } from "../_lib/rest-note";
import { areaLabel } from "../_lib/address";

/** 휴식 길이 보기 (분). 그 밖은 [직접 입력] */
const REST_PRESETS = [30, 60, 90];
import { formatKg } from "../_lib/stops";
import { truckSpecOf } from "../_adapters/route/tmap";
import type { Stop } from "../_lib/types";
import { buttonClass } from "@/lib/shared/button-style";
import { badge, btn, DEPART_OPTIONS, END_OPTIONS, input, sectionTitle } from "./ui";

const isContract = (d: Pick<Driver, "employment">) => d.employment === "contract";

/** 기사 정보(휴대폰·차량번호·차 크기·위치 동의) 고치는 곳. 새 탭으로 열어 올린 엑셀이 사라지지 않게 한다 */
const DRIVER_ADMIN = "/quote/delivery/ops#drivers";

const th = "border border-line px-2 py-1.5 font-semibold text-muted";
const td = "border border-line px-2 py-1.5";
/** 근교 묶기로 고를 수 있는 거리 (km). 회의: 근교 3~15km */
const SPAN_OPTIONS = [3, 5, 10, 15];

type PlanMainProps = Parameters<typeof PlanMain>[0];

/**
 * 배차 계획 탭 (2026-12-13 사용자 요청: [다음: 배차 계획]을 누르면 바로 출고 창고 · 기사님 고르기가 보이게).
 * 도로 거리표(TMAP)를 받는 동안에도 창고 · 기사님을 먼저 고른다. 계획(plan)은 거리표를 받은 뒤 생긴다.
 * 고르는 화면은 계획이 생겨도 같은 자리에 그대로 둔다 (고르던 체크가 사라지지 않게).
 */
export function PlanView({
  plan,
  waiting,
  lockedDriver,
  ...props
}: Omit<PlanMainProps, "plan"> & {
  /** 아직 거리표를 받는 중이면 null */
  plan: Plan | null;
  /** 계획이 없을 때 보이는 줄 (도로 거리 받는 중 · [계획 보기]) */
  waiting: React.ReactNode;
  /** 확정 운행이 있는 기사 (계획이 없을 때 쓴다) */
  lockedDriver: (id: string) => boolean;
}) {
  const depotTable = (compact: boolean) => (
    <LineDepotsTable
      stops={props.depotStops}
      depots={props.depots}
      map={props.lineDepots}
      auto={props.lineAuto}
      locked={props.depotLocked}
      onPick={props.onLineDepots}
      onDepotsChanged={props.onDepotsChanged}
      compact={compact}
      open={false}
    />
  );
  // ① 출고 창고 + 오늘 나오는 기사님 고르기. 고르기 전에는 이것만 보인다
  if (!props.driversPicked) {
    const depotBlock = !props.depots.length ? "창고를 먼저 등록하세요 (출고 창고 → 창고 관리)" : props.depotMissing > 0 ? `출고 창고를 안 고른 곳 ${props.depotMissing}곳` : null;
    return (
      <div className="flex flex-col gap-4">
        {depotTable(false)}
        <PickDrivers
          drivers={props.drivers}
          locked={(id) => (plan ? !!plan.locked[id] : lockedDriver(id))}
          fromLast={props.pickedFromLast}
          govCount={props.depotStops.filter((s) => s.gov).length}
          need={
            plan
              ? {
                  small: plan.recommend.drivers,
                  big: Math.ceil(plan.trips.filter((t) => t.solo === "관공서").length / Math.max(1, props.tripsPerTruck)),
                  stops: props.depotStops.length,
                  kg: plan.totalKg,
                  trips: plan.trips.length,
                }
              : null
          }
          dateLabel={props.dateLabel}
          blocked={depotBlock}
          onConfirm={props.onConfirmPick}
        />
        {plan ? null : waiting}
      </div>
    );
  }
  // 기사님은 골랐는데 거리표를 아직 받는 중
  if (!plan)
    return (
      <div className="flex flex-col gap-4">
        {depotTable(true)}
        {waiting}
      </div>
    );
  return <PlanMain {...props} plan={plan} />;
}

/**
 * 배차 계획: 오늘 배송 합계(권역은 보기용) → 추천 → 기사·규칙 조정 → [이 계획으로 배차]
 */
function PlanMain({
  plan,
  stopById,
  dateLabel,
  departTime,
  onDepartTime,
  drivers,
  onDriversChange,
  onAutoFit,
  // driversPicked · pickedFromLast · onConfirmPick 은 고르기 화면(PlanView)이 쓴다
  onRepick,
  maxStops,
  onMaxStops,
  maxSpanKm,
  onMaxSpanKm,
  tripsPerTruck,
  onTripsPerTruck,
  tripsOf,
  onTripsOf,
  depots,
  depotStops,
  lineDepots,
  lineAuto,
  depotLocked,
  depotMissing,
  onLineDepots,
  onDepotsChanged,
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
  /** 출발지(창고) 목록. 비어 있으면 출발지 칸에 기본 창고 · 창고 추가만 */
  depots: { id: string; name: string; isDefault: boolean }[];
  /** 운행 번호별 출발지 (0번 = 1번째 운행) */
  /** 오늘 배달할 곳 (출고 창고 표) */
  depotStops: Stop[];
  /** 품목별 출고 창고 */
  lineDepots: LineDepots;
  /** 지난번 창고로 자동으로 채운 줄 ('지난번 창고' 표시) */
  lineAuto: LineAuto;
  /** 확정한 운행에 든 곳 (창고를 못 바꿈) */
  depotLocked: (stopId: string) => boolean;
  /** 창고를 안 고른 품목이 있는 곳 수 (0 이어야 배차를 짠다) */
  depotMissing: number;
  onLineDepots: (lines: { stopId: string; row: number }[], depotId: string | null) => void;
  /** 창고를 추가 · 고치거나 지웠을 때 (창고 목록 다시 읽기) */
  onDepotsChanged: () => void;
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
  /** 그 날짜에 오늘 나오는 기사를 골랐는지. 아니면 ① 기사님 고르기만 보인다 */
  driversPicked: boolean;
  /** 지난번 고른 기사님으로 미리 체크해 둔 것인지 (안내 한 줄) */
  pickedFromLast: boolean;
  /** 나오는 기사 + 그날 톤수 (기사 id → kg) */
  onConfirmPick: (next: Driver[], tons: Record<string, number>) => void;
  /** ① 기사님 고르기로 돌아가기 */
  onRepick: () => void;
}) {
  // 확정 운행이 있는 기사: 계획에서 못 바꾼다 (잠금). 고치려면 [확정 목록]에서 확정 취소
  const lockedOf = (id: string) => plan.locked[id];
  const lockedN = Object.values(plan.locked).reduce((n, g) => n + g.trips.length, 0);
  // 다 확정해서 새로 짤 운행이 없으면 설정 칸 · 기사별 운행 횟수를 잠근다 (바꿔도 아무 일이 없어 헷갈림. 주문이 늘면 다시 풀림)
  const allLocked = lockedN > 0 && plan.trips.length === 0;
  const active = drivers.filter((d) => d.active || lockedOf(d.id));
  const rec = plan.recommend;
  const pv = plan.preview;
  const tripById = Object.fromEntries(plan.trips.map((t) => [t.id, t]));
  // 노선이 실제로 가는 지역 (예: 시흥·남동)
  const areaOfTrip = (t: { stops: { stopId: string }[]; regionId: string }) =>
    areaLabel(t.stops.map((x) => stopById[x.stopId]?.address ?? "")) || (REGION_BY_ID[t.regionId]?.name ?? "");
  const soloStops = new Set(plan.trips.filter((t) => t.solo && t.solo !== "관공서").flatMap((t) => t.stops.map((x) => x.stopId)));
  const govStops = new Set(plan.trips.filter((t) => t.solo === "관공서").flatMap((t) => t.stops.map((x) => x.stopId)));
  // 배송 합계 칸은 하루 전체 (확정한 운행 포함, 2026-12-10). 아래 추천 · 배정은 확정 안 한 것만
  const lockedTrips = Object.values(plan.locked).flatMap((g) => g.trips);
  const openIds = new Set(plan.trips.flatMap((t) => t.stops.map((x) => x.stopId)));
  const lockedOnly = new Set(lockedTrips.flatMap((t) => t.stops.map((x) => x.stopId)).filter((id) => !openIds.has(id)));
  const dayStops = plan.rows.reduce((n, r) => n + r.count, 0) + lockedOnly.size;
  const dayKg = plan.totalKg + lockedTrips.reduce((n, t) => n + t.loadKg, 0);
  // 확정 운행은 저장할 때 독차 표시가 없을 수 있어 들어간 곳으로 다시 본다
  const lockedSolo = lockedTrips.map((t) => ({ t, solo: soloOfTrip(t, stopById) }));
  const daySolo = new Set([...soloStops, ...lockedSolo.filter((x) => x.solo && x.solo !== "관공서").flatMap((x) => x.t.stops.map((y) => y.stopId))]);
  const dayGov = new Set([...govStops, ...lockedSolo.filter((x) => x.solo === "관공서").flatMap((x) => x.t.stops.map((y) => y.stopId))]);
  const bigOn = active.filter((d) => isBigTruck(d.capacityKg));
  const assignedKg = plan.trips.filter((t) => pv.byTrip[t.id]).reduce((s, t) => s + t.loadKg, 0);
  const leftStops = new Set(pv.unassigned.flatMap((u) => tripById[u.tripId]?.stops.map((s) => s.stopId) ?? []));
  const fix = plan.fix;
  // 한 곳이 차 톤수보다 많아 차 여러 대로 나눠 가는 곳 (예: 8톤 → 5톤 + 3톤)
  const splits = Object.entries(
    plan.trips.reduce<Record<string, { tripId: string; kg: number }[]>>((m, t) => {
      t.stops.forEach((x) => (m[x.stopId] ??= []).push({ tripId: t.id, kg: x.pieceKg }));
      return m;
    }, {}),
  )
    .filter(([, ps]) => ps.length > 1)
    .map(([stopId, ps]) => {
      const pieces = ps.slice().sort((a, b) => b.kg - a.kg);
      const last = pieces[pieces.length - 1];
      // 남은 조각이 다른 곳과 같은 차에 타면 그 곳 이름
      const withOthers = (tripById[last.tripId]?.stops ?? []).filter((x) => x.stopId !== stopId).map((x) => stopById[x.stopId]?.apartment ?? x.stopId);
      return { stopId, name: stopById[stopId]?.apartment ?? stopId, total: ps.reduce((s, p) => s + p.kg, 0), pieces: pieces.map((p) => p.kg), withOthers };
    });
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
      // 그냥 기사가 모자란 건 제목에 이미 나오니 적지 않는다
      if (!small.length && u.reason === "기사 부족") continue;
      out.push(small.length ? `${label}: ${small.map((d) => `${d.name}(${tonLabel(d.capacityKg)})`).join(", ")} 차엔 못 싣고, 다른 기사는 ${u.reason}` : `${label}: ${u.reason}`);
    }
    return out.slice(0, 3).join(" · ") + (out.length > 3 ? ` 외 운행 ${out.length - 3}개` : "");
  })();
  // 기사 하루: 노선 지역을 가는 순서대로, 사이에 상차(창고에서 쉬면 상차·휴식). 마우스를 올리면 시각과 아파트.
  // 출발 시각·쉬는 자리는 배정 때 정한 하루 일정(truck.day)을 그대로 쓴다
  const departMin = toMinutes(departTime);
  const dayOf = (truck: (typeof pv.trucks)[number]) => {
    const parts: { name: string; restIn: boolean; gap: string | null; solo: "지하" | "독차" | "관공서" | null }[] = [];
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
      tip.push(`${i + 1}번째 운행 ${fromMinutes(start)}~${fromMinutes(tm.back)} ${t.solo ? `[${t.solo === "관공서" ? "관공서" : "지하·독차"}] ` : ""}${region}: ${names.join(", ")}`);
      if (tm.rest) tip.push(`   휴식 ${fromMinutes(tm.rest.from)}~${fromMinutes(tm.rest.to)} (${names[tm.rest.afterStop] ?? ""} 하차 뒤)`);
      if (parts.length) parts[parts.length - 1].gap = depot ? "상차·휴식" : "상차";
      parts.push({ name: region, restIn: !!tm.rest, gap: null, solo: t.solo ?? null });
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
  // '다시 고르기 ▾' 메뉴 · 출고 창고 펼침
  const [menuOpen, setMenuOpen] = useState(false);
  const [depotOpen, setDepotOpen] = useState(false);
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
  // 출고 창고를 다 골라야 배차를 짠다 (기본 창고 없음)
  const depotBlock = !depots.length ? "창고를 먼저 등록하세요 (출고 창고 → 창고 관리)" : depotMissing > 0 ? `출고 창고를 안 고른 곳 ${depotMissing}곳` : null;
  // '다시 고르기 ▾': 파란 줄(또는 빨간 박스) 오른쪽 끝
  const repickMenu = (
    <span className="relative shrink-0">
      <button type="button" className={btn.secondary} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
        다시 고르기 ▾
      </button>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
          <div role="menu" className="absolute right-0 top-full z-40 mt-1 flex w-[220px] flex-col overflow-hidden rounded-lg border border-line bg-white py-1 text-body font-semibold shadow-lg">
            <button type="button" role="menuitem" className="px-4 py-2.5 text-left hover:bg-brand-sky-pale" onClick={() => { setMenuOpen(false); onRepick(); }}>
              기사님·톤수 다시 고르기
            </button>
            <button
              type="button"
              role="menuitem"
              className="px-4 py-2.5 text-left hover:bg-brand-sky-pale"
              onClick={() => {
                setMenuOpen(false);
                setDepotOpen(true);
                setTimeout(() => document.getElementById("line-depots")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
              }}
            >
              출고 창고 다시 고르기
            </button>
          </div>
        </>
      )}
    </span>
  );
  const depotTableOf = (compact: boolean) => (
    <LineDepotsTable stops={depotStops} depots={depots} map={lineDepots} auto={lineAuto} locked={depotLocked} onPick={onLineDepots} onDepotsChanged={onDepotsChanged} compact={compact} open={depotOpen} />
  );

  // ① 출고 창고 · 기사님 고르기는 PlanView 가 먼저 보인다 (driversPicked 가 false 면 여기 오지 않음)
  return (
    <div className="flex flex-col gap-4">
      {/* ① 출고 창고: 품목마다 창고 (다 골라야 배차) */}
      {depotTableOf(true)}
      {/* ③ 배송 합계: 총 배송지 · 총 무게를 가장 크게, 옆에 운행 수 · 지하·독차, 아래 권역(보기용, 묶는 건 가까운 곳끼리) 한 줄 */}
      <section className="rounded-card shadow-card border border-line bg-white px-5 py-[18px]">
        <h2 className={sectionTitle}>
          {dateLabel} 배송 합계
          {distanceNote && <span className="ml-auto flex items-center gap-2 text-sub font-normal text-muted">{distanceNote}</span>}
        </h2>
        {/* 이력 관리 카드 모양 · 흰 바탕 + 위 색 띠 (배송지 남색 · 무게 하늘 · 운행 연두 · 지하·독차 노랑 · 관공서 분홍, 없으면 회색) */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Tile label="총 배송지" value={`${dayStops}곳`} tone="navy" />
          <Tile label="총 무게" value={formatKg(dayKg)} tone="sky" />
          <Tile label="운행" note="5톤 기준" value={`${rec.trips + lockedTrips.length}개`} tone="green" />
          <Tile
            label="지하 · 독차"
            sub={[...daySolo].map((id) => stopById[id]?.apartment ?? id).join(", ")}
            value={`${daySolo.size}곳`}
            tone={daySolo.size ? "yellow" : "gray"}
          />
          <Tile
            label="관공서"
            sub={[...dayGov].map((id) => stopById[id]?.apartment ?? id).join(", ")}
            value={`${dayGov.size}곳`}
            tone={dayGov.size ? "pink" : "gray"}
          />
        </div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sub text-muted">
          {plan.rows.map((r) => (
            <span key={r.regionId || "none"} className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: r.color }} />
              <b className="text-ink">{r.name}</b> {r.count}곳 · {formatKg(r.kg)}
              {r.urgent > 0 && <span className="text-red-700">· 긴급 {r.urgent}</span>}
            </span>
          ))}
        </p>
      </section>

      {/* ④ 추천 + 조정 */}
      <section className="rounded-card shadow-card border border-line bg-white px-5 py-[18px]">
        <h2 className={sectionTitle}>이날 필요한 기사</h2>
        {fix ? (
          // 지금 켠 기사로는 다 못 가거나 약속에 늦음: 몇 톤 기사가 몇 명 더 필요한지 + 이유. 누구를 켤지는 아래 표에서 담당자가 고른다
          // 순서: 꺼진 기사님 켜기 → 기사님 2번 돌기 → 용달 부르기. 기사를 늘려도 늦는 곳은 배차 결과에서 빨갛게 보이고 담당자가 정한다
          <div className="mb-4 flex items-center gap-4 rounded-lg border-2 border-red-200 bg-red-50 px-4 py-3 text-body text-red-700">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-body">
              {leftStops.size > 0 ? (
                <>
                  <b>{[...leftStops].map((id) => stopById[id]?.apartment ?? id).join(", ")}</b>
                  {leftStops.size > 1 && ` ${leftStops.size}곳`}에 갈 기사님이 없어요
                </>
              ) : (
                <b>약속 시간에 늦는 운행이 {fix.late}개 있어요</b>
              )}
            </span>
            <span className="text-body">
              {whyLeft ||
                (leftStops.size > 0
                  ? `지금 켠 기사님 ${active.length}명이 정한 운행 횟수대로 돌면 차에 다 못 실어요.`
                  : `지금 켠 기사님 ${active.length}명으로는 약속 시간까지 다 못 돌아요.`)}
            </span>
            {fix.twice.length > 0 && (
              <span>
                ① <b>{fix.twice.map(driverLabel).join(", ")}</b>이 이날 <b>2번</b> 돌면 (배달 끝나고 창고로 돌아와 다시 싣고 한 번 더)
                {fix.short === 0 ? " 다 갈 수 있어요. 오른쪽 [해결하기]를 누르면 바로 바뀌어요." : " 조금 나아져요. [해결하기]를 누르면 바로 바뀌어요."}
              </span>
            )}
            {fix.short > 0 && (
              <span>
                {fix.twice.length > 0 ? "② 그래도 모자라면 " : "① "}
                <b>용달 {fix.short}대</b>를 더 불러야 해요. 사무실에서 용달을 부르고, 아래 기사 표에서 용달을 켜 주세요.
              </span>
            )}
            {fix.stillLate > 0 && (
              <span className="text-body">
                기사를 늘려도 약속에 늦는 운행 {fix.stillLate}개 (너무 멀거나 약속이 빠듯함) · 배차 결과에서 빨갛게 보이니 보낼지 다른 날로 할지 정하세요
              </span>
            )}
          </div>
            {fix.twice.length > 0 && (
              // 기사님 2번 돌기를 한 번에 적용. 용달은 사무실이 불러야 해서 버튼으로 켜지 않는다
              <button type="button" className={`${buttonClass("lg", "primary")} shrink-0`} onClick={() => fix.twice.forEach((d) => onTripsOf(d.id, 2))}>
                해결하기
              </button>
            )}
            {repickMenu}
          </div>
        ) : (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border-2 border-brand-sky bg-brand-sky-pale px-4 py-3">
            <span className="text-body">
              지금 기사 <b className="text-card text-brand-navy">{active.length}명</b>으로 {endTime}까지 다 돕니다
            </span>

            {plan.fewer != null && (
              <button type="button" className={`${btn.secondary} ml-auto`} onClick={onAutoFit} title="이날 최대·톤수·배송 마감·약속까지 보고, 이 수로 줄여도 다 도는지 확인한 값입니다">
                {plan.fewer}명으로도 됨 · 맞추기
              </button>
            )}
            <span className={plan.fewer != null ? "" : "ml-auto"}>{repickMenu}</span>
          </div>
        )}

        {/* 관공서: 큰 차(25톤) 기사님만 간다. 꼼꼼히 보라고 따로 적는다 */}
        {govStops.size > 0 && (!bigOn.length || fix) && (
          <div className={`mb-4 rounded-lg border px-4 py-2.5 text-body ${bigOn.length ? "border-line bg-[#f3f6fb] text-ink" : "border-red-200 bg-red-50 text-red-700"}`}>
            <span className={badge.gov}>관공서</span> <b>{govStops.size}곳</b> ·{" "}
            {bigOn.length ? (
              <>
                큰 차 <b>{bigOn.map((d) => `${d.name} 기사님(${tonLabel(d.capacityKg)})`).join(", ")}</b>이 갑니다
              </>
            ) : (
              <b>큰 차(25톤) 기사님을 위 표에서 켜 주세요. 관공서는 큰 차만 갑니다</b>
            )}
          </div>
        )}

        {/* 미리보기 결과: 못 가는 곳이 있을 때만 (다 가면 위 파란 줄에 다 있음) */}
        {pv.unassigned.length > 0 && <div
          className={`mb-4 rounded-lg border px-4 py-3 text-body ${
            !pv.unassigned.length ? "border-[#b7e4c7] bg-[#eefaf2] text-[#1e5a32]" : fix ? "border-line bg-[#f7f8fa] text-ink" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          이날 기사 <b>{active.length}명</b>으로 운행 <b>{plan.trips.length - pv.unassigned.length}/{plan.trips.length}개</b> ·{" "}
          <b>{formatKg(assignedKg)}</b> 배차 가능{lockedN > 0 && <span className="text-muted"> (🔒 확정 운행 {lockedN}번은 그대로)</span>}
          {pv.unassigned.length > 0 ? (
            <>
              {" "}
              · <b>{leftStops.size}곳</b> 못 감{fix && <span className="text-muted"> (위 참고)</span>}
              {!fix && <ul className="mt-1.5 flex flex-col gap-0.5 text-body">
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
          ) : null}
        </div>}

        {splits.length > 0 && (
          // 차 톤수보다 많은 곳: 그냥 두면 여러 대가 간다. 용달로 보낼지, 다음 날로 나눌지는 담당자가 정한다
          <div className="mb-4 flex flex-col gap-1 rounded-lg border-2 border-[#f5c27a] bg-[#fff6e8] px-4 py-3 text-body text-[#7a4a00]">
            <b>한 번에 못 싣는 곳 (차 톤수보다 많음)</b>
            {splits.map((s) => (
              <span key={s.stopId}>
                · <b>{s.name}</b> {formatKg(s.total)} → {s.pieces.map(formatKg).join(" + ")} (차 {s.pieces.length}대)
                {s.withOthers.length > 0 && <span className="text-body"> · 남은 {formatKg(s.pieces[s.pieces.length - 1])}은 {s.withOthers.join(", ")} 하고 같이 감</span>}
              </span>
            ))}
            <span className="text-body">
              그냥 두면 이대로 갑니다 · 남는 만큼 용달로 보내려면 아래 표에서 용달 켜기 · 다음 날로 넘기려면 배차 목록에서 무게 줄이기
            </span>
          </div>
        )}

        {/* 설정 칸: 모두 같은 너비 · 같은 간격. 다 확정했으면 잠금 (fieldset disabled) */}
        <fieldset disabled={allLocked} className={`m-0 min-w-0 border-0 p-0 ${allLocked ? "opacity-50" : ""}`} title={allLocked ? "확정한 운행만 있어 바꿀 게 없어요. 새 주문이 들어오면 다시 열려요" : undefined}>
        <div className="mb-4 grid grid-cols-2 items-end gap-x-4 gap-y-3 sm:grid-cols-4 xl:grid-cols-7">
          <label className="flex flex-col gap-1 text-sub font-semibold text-muted">
            {allLocked && "🔒 "}첫 운행 출발
            <ChoiceInput value={departTime} options={DEPART_OPTIONS.map((x) => ({ value: x, label: x }))} time onChange={onDepartTime} label="첫 운행 출발" />
          </label>
          <label className="flex flex-col gap-1 text-sub font-semibold text-muted">
            {allLocked && "🔒 "}한 번 운행에 최대 방문
            <ChoiceInput
              value={String(maxStops)}
              options={[{ value: "0", label: "제한 없음" }, ...Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}곳` }))]}
              unit="곳"
              min={1}
              max={30}
              onChange={(v) => onMaxStops(Number(v))}
              label="한 번 운행에 최대 방문"
              title="제한 없음이면 차 톤수와 배송 마감으로만 정합니다"
            />
          </label>
          <label className="flex flex-col gap-1 text-sub font-semibold text-muted" title="한 차에 싣는 아파트끼리 서로 모두 이 도로 거리 안이어야 묶습니다 (지역과 상관없이, 루티의 근교 묶기)">
            {allLocked && "🔒 "}근교 묶기 (아파트끼리)
            <ChoiceInput
              value={String(maxSpanKm)}
              options={SPAN_OPTIONS.map((n) => ({ value: String(n), label: `${n}km 이내` }))}
              unit="km"
              min={MIN_SPAN_KM}
              max={MAX_SPAN_KM}
              onChange={(v) => onMaxSpanKm(Number(v))}
              label="근교 묶기"
            />
          </label>
          <label className="flex flex-col gap-1 text-sub font-semibold text-muted" title="기사님 한 분이 하루에 창고에서 몇 번 싣고 나가는지 (보통 1번 · 다 돌면 퇴근)">
            {allLocked && "🔒 "}기사님 하루 운행 횟수
            <ChoiceInput
              value={String(tripsPerTruck)}
              options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n}번` }))}
              unit="번"
              min={1}
              max={9}
              onChange={(v) => onTripsPerTruck(Number(v))}
              label="기사님 하루 운행 횟수"
            />
          </label>
          <label className="flex flex-col gap-1 text-sub font-semibold text-muted">
            {allLocked && "🔒 "}운행 사이 상차
            <ChoiceInput
              value={String(reloadMin)}
              options={[0, 10, 20, 30, 40, 50, 60, 90].map((n) => ({ value: String(n), label: `${n}분` }))}
              unit="분"
              min={0}
              max={240}
              onChange={(v) => onReloadMin(Number(v))}
              label="운행 사이 상차"
            />
          </label>
          <label
            className="flex flex-col gap-1 text-sub font-semibold text-muted"
            title="점심 포함 하루 한 번. 희망 시간에 지장 없는 곳(하차를 마친 때 또는 창고에서 다시 실을 때) 중 12시에 가장 가까운 때 쉽니다. 11~14시를 벗어나면 이유를 주황 글씨로 적습니다"
          >
            {allLocked && "🔒 "}기사님 휴식시간
            <span className="flex w-full items-center gap-1.5">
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
              <select
                className={`${input} w-full min-w-0`}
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
            </span>
          </label>
          <label className="flex flex-col gap-1 text-sub font-semibold text-muted">
            {allLocked && "🔒 "}배송 마감
            <ChoiceInput value={endTime} options={END_OPTIONS.map((x) => ({ value: x, label: x }))} time onChange={onEndTime} label="배송 마감" />
          </label>
        </div>
        </fieldset>

        {lockedN > 0 && (
          <p className="mb-3 text-sub text-muted" title={LOCK_TIP}>
            🔒 확정한 운행 {lockedN}개는 그대로예요.{" "}
            {allLocked ? "새로 짤 운행이 없어 설정을 잠갔어요 (주문이 늘면 다시 열려요)." : "위 설정은 확정 안 한 운행에만 적용돼요."}
          </p>
        )}
        <h3 className="mb-1.5 flex items-center gap-2 text-body font-bold text-ink">
          이날 나오는 기사
        </h3>
        <table className="w-full border-collapse text-body">
          <thead>
            <tr className="bg-canvas text-left">
              <th className={`${th} w-[70px] text-center`}>이날</th>
              <th className={th} title="기사님·용달은 운영 관리 > 기사 관리에서 정합니다. 기사님은 추천 인원에 맞춰 저절로 켜지고, 용달은 연락해 본 뒤 직접 켭니다">
                기사
              </th>
              <th className={`${th} w-[90px]`}>차 톤수</th>
              <th className={`${th} w-[180px]`} title="운행마다 실은 양 (🔒 = 확정한 운행)">
                실린 양
              </th>
              <th className={`${th} w-[130px]`} title="이날 실은 양 합계 / 운행마다 차 톤수에서 남는 양의 합">
                합계 · 남는 양
              </th>
              <th className={`${th} w-[110px]`} title="이 기사만 이날 몇 번까지 도는지. 줄이면 남는 운행은 다른 기사에게 갑니다 (이날만, 다른 날짜는 기본)">
                이날 운행 횟수
              </th>
              <th
                className={th}
                title={
                  plan.realReady
                    ? "운행마다 TMAP 화물차 경로로 받은 실제 길 시간. [이 계획으로 배차]도 같은 값을 씁니다"
                    : "실제 길 시간을 받기 전이라 도로 거리 ÷ 평균 속도로 어림한 값"
                }
              >
                이날 일{" "}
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
            {drivers.filter((d) => !!plan.fix || d.active || !!lockedDay(d.id)).map((d) => {
              const truck = pv.trucks.find((k) => k.id === d.id);
              const lk = lockedDay(d.id);
              const on = d.active || !!lk;
              const newTrips = truck?.trips.filter((id) => tripById[id]).length ?? 0;
              return (
                <tr key={d.id} className={lk ? "bg-[#f4f5f7]" : d.active ? "" : "text-faint"} title={lk ? LOCK_TIP : undefined}>
                  <td className={`${td} text-center`}>
                    <input
                      type="checkbox"
                      className="size-4 cursor-pointer accent-brand-navy disabled:cursor-not-allowed disabled:opacity-50"
                      checked={on}
                      disabled={!!lk}
                      onChange={(e) => update(d.id, { active: e.target.checked })}
                      aria-label={`${d.name} 이날 배차`}
                    />
                  </td>
                  <td className={td}>
                    {/* 기사 정보는 기사 관리에서만 바꾼다 (여기서 바꾸면 기사 정보 자체가 바뀜). 여기서는 오늘 나오는지만 */}
                    {/* 이름은 한 줄로, 🔒 표시는 이름 아래 (옆에 두면 좁은 화면에서 이름이 한 글자씩 세로로 끊김) */}
                    <span className="flex flex-col items-start gap-0.5">
                      <span className="font-semibold whitespace-nowrap" title={[d.vehicleNo, vehicleLine(d)].filter(Boolean).join(" · ") || undefined}>
                        {driverLabel(d)}
                      </span>
                      {lk && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#e4e7ec] px-1.5 py-0.5 text-tag font-bold text-[#475467]" title={LOCK_TIP}>
                          🔒 확정 운행 {lockedOf(d.id)!.trips.length}번
                        </span>
                      )}
                    </span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-sub text-muted empty:hidden">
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
                        <td className={`${td} text-body tabular-nums`}>
                          {loads.map((x, i) => (
                            <span key={i} className={x.locked ? "text-muted" : ""}>
                              {i > 0 && " · "}
                              {x.locked && "🔒"}
                              {i + 1}번째 {tonLabel(x.kg)}
                            </span>
                          ))}
                        </td>
                        <td className={`${td} text-body tabular-nums`}>
                          <b>{tonLabel(sum)}</b> · 남는 {tonLabel(left)}
                        </td>
                      </>
                    );
                  })()}
                  <td className={td}>
                    {allLocked && <span className="mr-1" title="새로 짤 운행이 없어 잠갔어요">🔒</span>}
                    <select
                      className={`${input} h-8 px-1.5 text-body ${tripsOf[d.id] != null ? "font-bold text-brand-navy" : ""}`}
                      value={tripsOf[d.id] ?? ""}
                      disabled={!on || allLocked}
                      onChange={(e) => onTripsOf(d.id, e.target.value ? Number(e.target.value) : null)}
                      aria-label={`${d.name} 이날 최대 운행`}
                    >
                      <option value="">{tripsPerTruck}번</option>
                      {[1, 2, 3, 4, 5].filter((n) => n !== tripsPerTruck).map((n) => (
                        <option key={n} value={n} disabled={n < (lockedOf(d.id)?.trips.length ?? 0)}>
                          {n}번
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={`${td} text-body`}>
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
                            {i > 0 && <span className="mx-1 text-sub">→상차→</span>}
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
                                {i > 0 && <span className="mx-1 text-sub">→상차→</span>}
                                <span className="font-semibold">{n}</span>
                              </Fragment>
                            ))}
                            <span className="mx-1 text-sub">→상차→</span>
                          </span>
                        )}
                        {dayOf(truck).parts.map((p, i) => (
                          <Fragment key={i}>
                            <span className="font-semibold text-ink">{p.name}</span>
                            {p.solo && <span className={`${p.solo === "관공서" ? badge.gov : badge.solo} ml-1`}>{p.solo === "관공서" ? "관공서" : "독차"}</span>}
                            {p.restIn && <span className="text-sub text-muted">(휴식)</span>}
                            {p.gap && <span className="mx-1 text-sub text-muted">→{p.gap}→</span>}
                          </Fragment>
                        ))}{" "}
                        · {tonLabel(truck.trips.reduce((n, id) => n + (tripById[id]?.loadKg ?? 0), 0) + (lk?.kg ?? 0))} ·{" "}
                        <span className={workEndOf(truck) > toMinutes(endTime) ? "font-bold text-red-700" : ""}>
                          배송 끝 {fromMinutes(workEndOf(truck))} · 퇴근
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

        <div className="mt-3 flex items-center gap-3">
          <button type="button" className={`${btn.primary} ml-auto`} disabled={plan.trips.length === 0 || active.length === 0 || !!running} onClick={() => (depotBlock ? alertBlocked(depotBlock) : runOrWarn())}>
            {running ?? `이 계획으로 배차 (기사 ${active.length}명 · 운행 ${plan.trips.length - pv.unassigned.length}개)`}
          </button>
        </div>

        {warnOpen && (
          <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} onClick={() => setWarnOpen(false)}>
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="warn-title"
              className={`w-full max-w-[520px] ${DIALOG_PANEL} ${DIALOG_PAD}`}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 id="warn-title" className={`flex items-center gap-2 ${DIALOG_TITLE} text-red-700`}>
                못 가는 곳이 {leftStops.size}곳 있습니다
              </h3>
              <p className="mt-2 text-body text-ink">
                기사 {active.length}명으로 못 보내는 운행 {pv.unassigned.length}개 → 이대로 배차하면 <b>추가 기사</b>에게 배정
              </p>
              <ul className="mt-3 max-h-[220px] space-y-1.5 overflow-y-auto rounded-lg bg-red-50 px-4 py-3 text-body text-red-700">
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

/** 출고 창고를 다 안 골랐을 때 버튼을 누르면: 알림을 띄우고 출고 창고 표로 올라간다 */
function alertBlocked(why: string) {
  window.alert(`${why}.
위 출고 창고에서 먼저 골라 주세요.`);
  document.getElementById("line-depots")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** 그날 톤수로 고를 수 있는 값 (kg). 회사 기사님 차는 4.5~5톤 (2차 미팅: 4.7톤 · 5톤). 다르면 직접 입력 */
const TON_CHOICES = [4500, 4700, 5000, 25000];

/**
 * ① 그 날짜에 나오는 기사님 고르기. 시즌 기사님도 그날 못 나올 수 있어 담당자가 먼저 고른다.
 * 그날 타고 오는 차 톤수도 여기서 고른다 (그날만. 기사 관리 톤수는 그대로).
 * 용달은 처음 목록에 없다. [+ 기사님 추가]를 펼쳐 남은 기사님(용달 등)을 넣을 수 있다 (2026-12-11).
 * 확정 운행이 있는 기사는 빼지 못한다 (🔒).
 */
function PickDrivers({
  drivers,
  locked,
  fromLast,
  govCount,
  need,
  dateLabel,
  blocked,
  onConfirm,
}: {
  /** 오늘 필요한 기사님 (어림): 5톤 기준 추천 인원(plan.recommend) + 관공서 큰 차. 고르기 전에 보여 준다. null = 도로 거리를 받는 중이라 아직 모름 */
  need: { small: number; big: number; stops: number; kg: number; trips: number } | null;
  drivers: Driver[];
  locked: (id: string) => boolean;
  fromLast: boolean;
  /** 오늘 관공서 곳 수. 있는데 큰 차 기사님이 안 켜져 있으면 큰 차 기사님 한 명을 켜 둔다 (담당자가 확인) */
  govCount: number;
  dateLabel: string;
  /** 배차를 짤 수 없는 까닭 (출고 창고 안 고름 등) */
  blocked: string | null;
  onConfirm: (next: Driver[], tons: Record<string, number>) => void;
}) {
  // 용달은 여기서 고르지 않는다 (목록에 없음). 켜져 있어도 여기 체크에는 넣지 않는다. 큰 차(관공서용)는 용달이어도 여기서 고른다
  const pickable = (d: Driver) => !isContract(d) || isBigTruck(d.capacityKg);
  const [on, setOn] = useState<Set<string>>(() => new Set(drivers.filter((d) => (d.active && pickable(d)) || locked(d.id)).map((d) => d.id)));
  const [tons, setTons] = useState<Record<string, number>>(() => Object.fromEntries(drivers.map((d) => [d.id, d.capacityKg])));
  // 관공서가 있는데 큰 차 기사님이 아무도 안 켜져 있으면, 큰 차 기사님 한 명(지난번 고른 분이 있으면 그분, 없으면 기사 목록 순서 첫 분)을 켠다.
  // 관공서가 생길 때 한 번만 한다 (담당자가 끄면 다시 켜지 않음)
  const [govSeen, setGovSeen] = useState(false);
  const [govAuto, setGovAuto] = useState<Driver | null>(null);
  if (govCount > 0 && !govSeen) {
    setGovSeen(true);
    const bigOn = drivers.some((d) => on.has(d.id) && isBigTruck(tons[d.id] ?? d.capacityKg));
    const pick = bigOn ? undefined : drivers.find((d) => isBigTruck(tons[d.id] ?? d.capacityKg));
    if (pick) {
      setOn((prev) => new Set(prev).add(pick.id));
      setGovAuto(pick);
    }
  }
  /** 직접 입력 중인 기사 (톤 글자) */
  const [typing, setTyping] = useState<Record<string, string>>({});
  const toggle = (id: string) =>
    setOn((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  // [+ 기사님 추가]로 목록에 넣은 분 (용달 등 처음 목록에 없던 분)
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [showRest, setShowRest] = useState(false);
  const list = drivers.filter((d) => pickable(d) || locked(d.id) || added.has(d.id));
  /** 목록에 없는 남은 기사님 (용달 등): [+ 기사님 추가]를 누르면 보인다 */
  const rest = drivers.filter((d) => !list.includes(d));
  /** 그날 톤수 (기사 관리에서 새로 넣고 돌아온 기사는 아직 없어서 기사 관리 톤수) */
  const tonOf = (d: Driver) => tons[d.id] ?? d.capacityKg;
  // 차량 높이·길이: 톤수 칸과 같은 크기의 읽기 전용 칸
  const sizeBox = "flex h-8 w-[90px] items-center rounded-md border border-line bg-[#f4f5f7] px-2.5 text-body tabular-nums text-ink";
  const tonOk = (id: string) => typing[id] == null || (Number(typing[id]) >= 1 && Number(typing[id]) <= 30);
  return (
    <section className="rounded-card shadow-card border border-line bg-white px-5 py-[18px]">
      <h2 className={sectionTitle}>{dateLabel}에 나오는 기사님</h2>
      {/* 한 줄: 왼쪽 오늘 필요 인원 · 오른쪽 기사 관리 링크 */}
      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {!need && <p className="m-0 text-body text-muted">필요 인원은 도로 거리를 받은 뒤 나와요</p>}
        {need && need.trips > 0 && (
          <p className="m-0 text-body text-ink">
            이날 필요: <b>5톤 기사님 {need.small}명</b>
            {need.big > 0 && (
              <>
                {" "}
                + <b>관공서 25톤 {need.big}명</b>
              </>
            )}
            <span className="ml-1 text-sub text-muted">(어림)</span>
          </p>
        )}
        {(() => {
          const picked = list.filter((d) => on.has(d.id) || locked(d.id));
          const big = picked.filter((d) => isBigTruck(tons[d.id] ?? d.capacityKg)).length;
          const small = picked.length - big;
          // 필요 인원을 아직 모르면(도로 거리 받는 중) 고른 수만
          if (!need)
            return (
              <span className="text-body tabular-nums">
                <span className="mr-2 text-line">|</span>
                고른 기사님 <b>{picked.length}명</b>
              </span>
            );
          const short = Math.max(0, need.small - small) + Math.max(0, need.big - big);
          const extra = Math.max(0, small - need.small) + Math.max(0, big - need.big);
          return (
            <span className="text-body tabular-nums">
              {need.trips > 0 && <span className="mr-2 text-line">|</span>}
              고른 기사님 <b>{picked.length}명</b> / 필요 {need.small + need.big}명{" "}
              {short > 0 ? (
                <b className="text-[#b54708]">· {short}명 모자라요</b>
              ) : extra > 0 ? (
                <span className="text-muted">· {extra}명 남아요 (빼도 돼요)</span>
              ) : (
                <b className="text-[#1e7a3c]">✓</b>
              )}
            </span>
          );
        })()}

        <p className="m-0 ml-auto text-body">
          <a href={DRIVER_ADMIN} target="_blank" rel="noopener" className="font-semibold text-brand-navy underline">
            기사 관리 ↗
          </a>
        </p>
      </div>
      {fromLast && <p className="mb-1 text-body font-semibold text-[#b54708]">지난번 고른 기사님으로 미리 체크했어요. 이날도 맞는지 확인하세요 (용달은 빼 둠).</p>}
      {govCount > 0 && !list.some((d) => on.has(d.id) && isBigTruck(tons[d.id] ?? d.capacityKg)) && (
        <p className="mb-1 text-body font-semibold text-red-700">관공서가 {govCount}곳 있어요. 큰 차(25톤) 기사님을 켜 주세요. 없으면 기사 관리에서 추가하거나 이날 차 톤수를 25톤으로 바꾸세요.</p>
      )}
      <ul className="my-3 flex flex-col divide-y divide-line-soft rounded-card border border-line">
        {/* 칸 제목: 톤수 · 차량 높이 · 차량 길이를 한 표처럼 */}
        <li className="flex items-center gap-3 bg-[#f8f9fb] px-4 py-1.5 text-sub font-semibold text-muted">
          <span className="w-[240px]">기사님</span>
          <span className="flex items-center gap-2">
            <span className="w-[110px]">이날 차 톤수</span>
            <span className="w-[90px]">차량 높이</span>
            <span className="w-[90px]">차량 길이</span>
          </span>
        </li>
        {list.map((d) => {
          const lk = locked(d.id);
          return (
            <li key={d.id} className={`flex items-center gap-3 px-4 py-2 text-body ${lk ? "bg-[#f4f5f7]" : ""}`}>
              <label className={`flex w-[240px] items-center gap-3 py-0.5 ${lk ? "cursor-not-allowed" : "cursor-pointer"}`} title={lk ? "확정한 운행이 있어 뺄 수 없어요. 빼려면 [확정 목록]에서 [확정 취소]" : undefined}>
                <input type="checkbox" className="size-4 accent-brand-navy" checked={lk || on.has(d.id)} disabled={lk} onChange={() => toggle(d.id)} />
                <b className="w-[180px] truncate text-ink">{driverLabel(d)}</b>
                {lk && <span className="text-sub font-bold text-[#475467]">🔒 확정 운행 있음</span>}
              </label>
              {/* 오늘 차: 톤수 · 높이 · 길이를 같은 모양 칸으로 붙여서 */}
              <span className="flex items-center gap-2">
              {/* 직접 입력이면 숫자 칸(톤)이 ▾ 칸 자리에 오고 ▾ 칸은 그 오른쪽 */}
              {(typing[d.id] != null || !TON_CHOICES.includes(tonOf(d))) && (
                <span className="flex w-[110px] items-center gap-1">
                  <input
                    className={`${input} h-8 w-full min-w-0 text-right !bg-[#fef3c7] font-semibold ${tonOk(d.id) ? "!border-[#f5b400]" : "!border-red-700"}`}
                    inputMode="decimal"
                    value={typing[d.id] ?? String(tonOf(d) / 1000)}
                    disabled={lk}
                    aria-label={`${d.name} 그날 차 톤수 직접 입력`}
                    onChange={(e) => {
                      const t = e.target.value.replace(/[^\d.]/g, "");
                      setTyping((p) => ({ ...p, [d.id]: t }));
                      const kg = Math.round(Number(t) * 1000);
                      if (kg >= 1000 && kg <= 30000) setTons((p) => ({ ...p, [d.id]: kg }));
                    }}
                  />
                  톤
                </span>
              )}
              {/* 그날 톤수: 4.5 / 4.7 / 5톤, 아니면 직접 입력 (톤) */}
              <select
                className={`${input} h-8 w-[110px] ${lk ? "" : "!border-[#f5b400] !bg-[#fef3c7] font-semibold"}`}
                value={typing[d.id] != null || !TON_CHOICES.includes(tonOf(d)) ? "custom" : String(tonOf(d))}
                disabled={lk}
                aria-label={`${d.name} 그날 차 톤수`}
                onChange={(e) => {
                  if (e.target.value === "custom") return setTyping((p) => ({ ...p, [d.id]: String(tonOf(d) / 1000) }));
                  setTyping((p) => {
                    const n = { ...p };
                    delete n[d.id];
                    return n;
                  });
                  setTons((p) => ({ ...p, [d.id]: Number(e.target.value) }));
                }}
              >
                {TON_CHOICES.map((kg) => (
                  <option key={kg} value={kg}>
                    {tonLabel(kg)}
                  </option>
                ))}
                <option value="custom">직접 입력</option>
              </select>
              {/* 길찾기에 쓰는 차량 높이·길이 (기사 관리 값, 없으면 톤수 기본값) */}
              {(() => {
                const sp = truckSpecOf(tonOf(d), { heightCm: d.heightCm, lengthCm: d.lengthCm });
                const m = (cm: number) => `${(cm / 100).toFixed(1)}m`;
                return (
                  <>
                    <span className={sizeBox} title="기사 관리에서 바꿔요">{m(sp.heightCm)}</span>
                    <span className={sizeBox} title="기사 관리에서 바꿔요">{m(sp.lengthCm)}</span>
                  </>
                );
              })()}
              </span>
              {/* 관공서라 자동으로 켠 큰 차 기사님: 같은 줄 오른쪽 말풍선 (끄거나 ✕ 누르면 사라짐) */}
              {govAuto?.id === d.id && on.has(d.id) && (
                <span className="relative ml-2 inline-flex items-center gap-2 rounded-lg border border-[#f5c76a] bg-[#fff8e6] py-1.5 pr-2 pl-3 text-body font-semibold text-[#8a5a00] shadow-sm" role="status">
                  <span aria-hidden className="absolute top-1/2 -left-[6px] size-2.5 -translate-y-1/2 rotate-45 border-b border-l border-[#f5c76a] bg-[#fff8e6]" />
                  관공서라 자동으로 켰어요 · 다른 분이 오면 바꿔 주세요
                  <button type="button" className="cursor-pointer rounded px-1 text-[#8a5a00] hover:bg-[#fdecc8]" onClick={() => setGovAuto(null)} aria-label="안내 닫기">
                    ✕
                  </button>
                </span>
              )}
            </li>
          );
        })}
        {/* [+ 기사님 추가]: 목록에 없는 남은 기사님(용달 등)을 펼쳐 고른다. 처음 오는 분은 기사 관리에서 등록 (새 탭) */}
        <li>
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-body font-semibold text-brand-navy hover:bg-canvas"
            aria-expanded={showRest}
            onClick={() => setShowRest((v) => !v)}
          >
            + 기사님 추가
            <span className="text-sub font-normal text-muted">{rest.length ? `남은 기사님 ${rest.length}명` : "남은 기사님 없음"}</span>
            <span className={`ml-auto ${"w-3 text-center text-tag font-normal text-faint"}`} aria-hidden>
              {showRest ? "▲" : "▼"}
            </span>
          </button>
          {showRest && (
            <div className="border-t border-line-soft bg-canvas px-4 py-2">
              {rest.length === 0 && <p className="m-0 py-1 text-body text-muted">목록에 없는 기사님이 없어요.</p>}
              {rest.map((d) => (
                <div key={d.id} className="flex items-center gap-3 py-1 text-body">
                  <b className="w-[180px] truncate text-ink">{driverLabel(d)}</b>
                  <span className="w-[60px] text-muted tabular-nums">{tonLabel(d.capacityKg)}</span>
                  {isContract(d) && <span className="text-sub text-muted">용달</span>}
                  <button
                    type="button"
                    className={`${btn.small} ml-auto`}
                    onClick={() => {
                      setAdded((p) => new Set(p).add(d.id));
                      setOn((p) => new Set(p).add(d.id));
                    }}
                  >
                    추가
                  </button>
                </div>
              ))}
              <a href={DRIVER_ADMIN} target="_blank" rel="noopener" className="mt-1 inline-block py-1 text-sub text-muted underline underline-offset-2 hover:text-brand-navy" title="운영 관리의 기사 관리가 새 탭으로 열립니다. 저장하고 이 탭으로 돌아오면 여기 나옵니다">
                처음 오는 분은 기사 관리에서 등록 ↗
              </a>
            </div>
          )}
        </li>
      </ul>
      {/* 다음 단계로 가는 버튼: 오른쪽 아래 (다른 단계의 '다음 →' 버튼과 같은 자리). 왼쪽에 고른 인원 / 필요 인원 */}
      <div className="flex justify-end">
        <button
          type="button"
          className={btn.primary}
          disabled={list.every((d) => !on.has(d.id) && !locked(d.id)) || list.some((d) => !tonOk(d.id))}
          onClick={() => (blocked ? alertBlocked(blocked) : onConfirm(drivers.map((d) => ({ ...d, active: locked(d.id) || ((pickable(d) || added.has(d.id)) && on.has(d.id)) })), tons))}
        >
          이 기사님들로 배차 짜기 →
        </button>
      </div>
    </section>
  );
}

/** 칸 색: band = 위 띠, ink = 숫자·단위 */
const TILE_TONE = {
  navy: { band: "#1f2a61", ink: "#1f2a61" },
  sky: { band: "#1c96cc", ink: "#13739f" },
  green: { band: "#7cbf2f", ink: "#4c8a1c" },
  yellow: { band: "#e6bb12", ink: "#a86200" },
  pink: { band: "#e0457b", ink: "#c2346a" },
  gray: { band: "#dde1ea", ink: "var(--color-faint)" },
} as const;

/**
 * 배송 합계의 숫자 칸 (다섯 칸 같은 크기). 견적 이력 관리의 단계 카드와 같은 배치: 왼쪽 이름, 오른쪽 큰 숫자와 그 아래 작은 글씨.
 * note = 이름 바로 옆 작은 글씨("5톤 기준"), sub = 숫자 아래 글씨(곳 이름 목록, 없으면 그리지 않음).
 * 높이는 이력 관리 카드와 같은 88px(위 띠 4px 포함)로 두고, 이름과 숫자를 세로 가운데에 맞춘다.
 * 좁으면 숫자 아래 글씨만 잘린다(이름은 꺾지 않고 숫자는 그대로). 전체 글은 마우스를 올리면 보인다
 */
function Tile({ label, note, sub, value, tone }: { label: string; note?: string; sub?: string; value: string; tone: keyof typeof TILE_TONE }) {
  const { band, ink } = TILE_TONE[tone];
  // "18.4톤" → 숫자 "18.4" + 단위 "톤"
  const [, number, unit] = value.match(/^([\d.,]+)\s*(.*)$/) ?? [null, value, ""];
  return (
    <div className="flex h-full min-h-[88px] min-w-0 flex-col justify-center rounded-card border border-t-4 border-line bg-white" style={{ borderTopColor: band }} title={sub || undefined}>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex-none text-body leading-tight font-bold whitespace-nowrap text-ink">
          {label}
          {note && <span className="ml-1.5 text-sub font-normal text-muted">{note}</span>}
        </span>
        <span className="min-w-0 flex-1 text-right">
          <span className="block text-num leading-none font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums" style={{ color: ink }}>
            {number}
            {unit && <span className="ml-0.5 text-body font-bold tracking-normal">{unit}</span>}
          </span>
          {sub && <span className="mt-1 block truncate text-sub font-semibold text-faint">{sub}</span>}
        </span>
      </div>
    </div>
  );
}

/**
 * 설정 칸: 고르기 ▾ + 직접 입력. 직접 입력이면 숫자(또는 시각) 칸이 ▾ 칸 자리에 오고 ▾ 칸은 오른쪽 (기사님 톤수와 같은 모양).
 * 저장된 값이 고르기 목록에 없으면(예: 07:45) 처음부터 직접 입력으로 보인다. 칸을 벗어나거나 Enter 면 반영
 */
function ChoiceInput({
  value,
  options,
  onChange,
  label,
  title,
  time,
  unit,
  min = 0,
  max = 999,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  label: string;
  title?: string;
  /** 시각(HH:MM) 입력 */
  time?: boolean;
  unit?: string;
  min?: number;
  max?: number;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  const preset = options.some((o) => o.value === value);
  const custom = typing != null || !preset;
  const commit = (raw: string) => {
    if (time) {
      const m = raw.match(/^(\d{1,2}):(\d{2})$/);
      if (m && Number(m[1]) < 24 && Number(m[2]) < 60) onChange(`${m[1].padStart(2, "0")}:${m[2]}`);
      return;
    }
    const n = Math.round(Number(raw));
    if (raw.trim() !== "" && Number.isFinite(n)) onChange(String(Math.min(max, Math.max(min, n))));
  };
  return (
    <span className="flex w-full items-center gap-1.5 text-ink" title={title}>
      {custom && (
        <span className="flex items-center gap-1">
          <input
            key={value}
            type={time ? "time" : "text"}
            inputMode={time ? undefined : "numeric"}
            className={`${input} ${time ? "w-[110px]" : "w-[70px] text-right"}`}
            defaultValue={time ? value : value === "0" && !preset ? "" : value}
            aria-label={`${label} 직접 입력`}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          {unit && <span className="text-sub font-normal text-muted">{unit}</span>}
        </span>
      )}
      <select
        className={`${input} w-full min-w-0`}
        value={custom ? "custom" : value}
        aria-label={label}
        onChange={(e) => {
          if (e.target.value === "custom") return setTyping(value);
          setTyping(null);
          onChange(e.target.value);
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        <option value="custom">직접 입력</option>
      </select>
    </span>
  );
}
