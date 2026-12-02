"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { geocodeAddresses, parseUpload, routeVehicles, travelTimes, type GeocodeItem } from "../actions";
import { confirmedDateOf, loadConfirmations, saveConfirmations, withStopDate, type Confirmations } from "../_lib/confirmations";
import { DEFAULT_MAX_STOPS, planVehicles, timeline, toMinutes } from "../_lib/dispatch";
import { assignTripsUrgentIfShort, fitDrivers, loadDrivers, saveDrivers, tonLabel, tripDepartures, type Driver } from "../_lib/fleet";
import { checkNotes, weekdayName, type NoteCheck } from "../_lib/notes";
import { buildPlan, tripWindow, windowCostOf } from "../_lib/plan";
import { DEPOT, REGIONS, REGION_BY_ID } from "../_lib/regions";
import { releaseOrderHtml } from "../_lib/release-order";
import { isLocked, loadLocks, lockOfStop, lockTrip, remainingStops, resolveLocks, saveLocks, unlockTrip, type LockedTrip, type Locks } from "../_lib/locks";
import { findIssues, formatKg, groupStops } from "../_lib/stops";
import { loadWindows, saveWindows, setSavedWindow, withWindow, type SavedWindows, type TimeWindow } from "../_lib/time-window";
import { travelSecFn, type TravelTable } from "../_lib/travel";
import type { PlannedVehicle, RoutedVehicle, Stop } from "../_lib/types";
import { orderDateOf, URGENT_DAYS, urgencyOf, type Urgency } from "../_lib/urgency";
import { IssueTable, type StopFix } from "./issue-table";
import { ListBuilder } from "./list-builder";
import { PlanView } from "./plan-view";
import { ParallelRecordButton } from "./parallel-record";
import { ResultView } from "./result-view";
import { FreightView } from "./freight-view";
import { FuelCostView } from "./fuel-cost-view";
import { badge, btn, sectionTitle } from "./ui";

const GEOCODE_CHUNK = 60;
const ROUTE_CHUNK = 6;

type Tab = "list" | "plan" | "result" | "issues";
type Saving = { vehicles: number; km: number; baseVehicles: number };
type Unassigned = { tripId: string; reason: string; regionId: string; loadKg: number; stopIds: string[] };
type Sheet = {
  fileName: string;
  sheetName: string;
  rowCount: number;
  hasOrderedMarks: boolean;
  missingColumns: string[];
  /** 확정 배송일 칸 이름 (없으면 null) */
  dateColumn: string | null;
  /** 엑셀 날짜가 고른 배차 날짜와 같아 그 날 배차 목록에 바로 넣은 곳 수 */
  autoToday: number;
  /** 고른 날짜는 아니지만 엑셀에 다른 날짜로 확정돼 그 날짜 목록에 넣은 곳 수 */
  autoOther: number;
  /** 엑셀 올릴 때 고른 배차 날짜 */
  forDate: string;
  /** 약속 시간 칸 이름 (없으면 null) */
  timeColumn: string | null;
  /** 엑셀 시간 칸·메모에서 약속 시간을 읽은 곳 수 */
  windowCount: number;
};
type Travel = TravelTable & { key: string; live: boolean; failed: number; error?: string };
type Geo = { done: number; total: number; service: string; storable: boolean; failed: number; apiError: string | null };

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function applyGeocode(s: Stop, item: GeocodeItem): Stop {
  const next: Stop = { ...s, geocoded: true, coord: item.coord, regionId: s.regionFixed ? s.regionId : (item.regionId ?? s.regionId) };
  next.issues = findIssues(next);
  return next;
}

/** 이동 시간표가 어떤 배송지 묶음으로 만든 것인지 (좌표까지 같아야 같은 표) */
const travelKeyOf = (list: Stop[]) => list.map((s) => `${s.id}@${s.coord?.lat},${s.coord?.lng}`).sort().join("|");

const md = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");
const dayLabel = (d: string) => (d ? `${md(d)} (${weekdayName(d)})` : "날짜 미선택");

export function DispatchApp({ today }: { today: string }) {
  // 배차 날짜와 계획 설정
  // 처음에는 날짜를 정하지 않는다. 담당자가 배차할 날짜를 직접 고른다.
  const [deliveryDate, setDeliveryDate] = useState("");
  const [departTime, setDepartTime] = useState("08:00");
  const [maxStops, setMaxStops] = useState(DEFAULT_MAX_STOPS);
  const [drivers, setDriversState] = useState<Driver[]>(() => loadDrivers());
  const [tripsPerTruck, setTripsPerTruck] = useState(3);
  const [reloadMin, setReloadMin] = useState(30);
  const [endTime, setEndTime] = useState("18:00");

  // 엑셀
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [orderedOnly, setOrderedOnly] = useState(false);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // 날짜별 배차 목록 (견적번호 → 배차 날짜). 이 브라우저에 저장돼 새로고침해도 남는다.
  const [dates, setDates] = useState<Confirmations>(() => loadConfirmations());
  // 담당자가 직접 정한 약속 시간대 (견적번호 → 시간대). 이 브라우저에 저장된다.
  const [savedWindows, setSavedWindows] = useState<SavedWindows>(() => loadWindows());
  const [tab, setTab] = useState<Tab>("list");
  const [issueRegion, setIssueRegion] = useState("");

  // 결과
  const [routed, setRouted] = useState<RoutedVehicle[] | null>(null);
  const [routeService, setRouteService] = useState("");
  const [routeProgress, setRouteProgress] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const [saving, setSaving] = useState<Saving | null>(null);
  const [unassigned, setUnassigned] = useState<Unassigned[]>([]);
  // 확정한 노선 (날짜 → 노선). 이 브라우저에 저장돼 새로고침해도 남는다.
  const [locks, setLocks] = useState<Locks>(() => loadLocks());
  // 배송지가 목록에서 빠져 이번 배차에서 확정을 푼 노선 수
  const [lockDropped, setLockDropped] = useState(0);

  const weekday = weekdayName(deliveryDate);
  const dayLocks = useMemo(() => locks[deliveryDate] ?? [], [locks, deliveryDate]);
  const departMin = toMinutes(departTime);
  const stopById = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, s])), [stops]);

  const useOrdered = orderedOnly && !!sheet?.hasOrderedMarks;
  const inScope = useMemo(() => (useOrdered ? stops.filter((s) => s.orders.some((o) => o.ordered)) : stops), [stops, useOrdered]);
  const issueStops = useMemo(() => inScope.filter((s) => s.issues.length > 0), [inScope]);
  // 위치(좌표)까지 확인된 곳만 대기 목록에 넣는다. 못 찾으면 확인 필요로 간다.
  const readyStops = useMemo(() => inScope.filter((s) => s.issues.length === 0 && s.geocoded && !!s.coord), [inScope]);
  const geocoding = geo !== null && geo.done < geo.total;
  // 엑셀을 읽고 위치 확인이 모두 끝나야 목록과 숫자를 보여 준다 (조금씩 늘어나면 헷갈린다).
  const loading = !!busy || geocoding || (!!sheet && geo === null);

  const checks: Record<string, NoteCheck> = useMemo(() => {
    const out: Record<string, NoteCheck> = {};
    for (const s of stops) out[s.id] = checkNotes(s.notes, s.orders.map((o) => o.receivedAt).filter(Boolean).sort()[0] ?? "", deliveryDate);
    return out;
  }, [stops, deliveryDate]);
  const urgency: Record<string, Urgency | null> = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, urgencyOf(s, today)])), [stops, today]);
  const orderDate = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, orderDateOf(s)?.date ?? ""])), [stops]);
  const orderBasis = stops.some((s) => s.orders.some((o) => o.orderedAt)) ? "발주일" : "접수일";

  const dateOf = (s: Stop) => confirmedDateOf(s, dates);
  // 대기 목록: 아직 어느 날짜에도 넣지 않은 곳
  const waiting = useMemo(() => readyStops.filter((s) => !confirmedDateOf(s, dates)), [readyStops, dates]);
  // 고른 날짜의 배차 목록
  const chosen = useMemo(() => (deliveryDate ? readyStops.filter((s) => confirmedDateOf(s, dates) === deliveryDate) : []), [readyStops, dates, deliveryDate]);
  const chosenKg = chosen.reduce((sum, s) => sum + s.weightKg, 0);
  // 날짜에 넣었지만 확인 필요로 빠진 곳
  const datedIssueStops = deliveryDate ? issueStops.filter((s) => confirmedDateOf(s, dates) === deliveryDate) : [];
  const urgentWaiting = waiting.filter((s) => urgency[s.id]?.urgent).length;

  // 배차 날짜 목록: 목록이 있는 날짜 + 지금 고른 날짜
  const dateTabs = useMemo(() => {
    const set = new Set<string>(deliveryDate ? [deliveryDate] : []);
    for (const s of [...readyStops, ...issueStops]) {
      const d = confirmedDateOf(s, dates);
      if (d) set.add(d);
    }
    return [...set].sort().map((d) => {
      const list = readyStops.filter((s) => confirmedDateOf(s, dates) === d);
      return { date: d, count: list.length, kg: list.reduce((sum, s) => sum + s.weightKg, 0) };
    });
  }, [readyStops, issueStops, dates, deliveryDate]);

  // 실제 이동 시간표 (배차 계획을 열 때 카카오로 받는다. 저장하지 않고 이 화면에서만 쓴다)
  const [travel, setTravel] = useState<Travel | null>(null);
  const [travelProgress, setTravelProgress] = useState<string | null>(null);
  const travelBusy = useRef(false);
  const travelReady = !!travel && travel.key === travelKeyOf(chosen);
  // 시간표에 없는 쌍(창고 기준 10km 넘게 떨어진 배송지끼리 등)은 직선 거리로 어림한다.
  const travelSec = useMemo(
    () => (travel?.live ? travelSecFn(travel, readyStops.filter((s) => s.coord).map((s) => ({ id: s.id, coord: s.coord! }))) : undefined),
    [travel, readyStops],
  );

  /** 고른 배송지들의 실제 이동 시간표를 권역별로 받는다 (같은 권역끼리만 묶으므로 권역 안만 받으면 된다) */
  async function loadTravel(list: Stop[]) {
    const key = travelKeyOf(list);
    if (list.length === 0 || travelBusy.current || travel?.key === key) return;
    travelBusy.current = true;
    const groups = [...new Set(list.map((s) => s.regionId ?? ""))].map((r) => list.filter((s) => (s.regionId ?? "") === r && s.coord));
    const sec = new Map<string, number>();
    let failed = 0;
    let error: string | undefined;
    let service = "";
    let live = true;
    try {
      for (let i = 0; i < groups.length; i++) {
        setTravelProgress(`실제 이동 시간 받는 중… 권역 ${i + 1}/${groups.length}`);
        const res = await travelTimes(groups[i].map((s) => ({ id: s.id, lat: s.coord!.lat, lng: s.coord!.lng })));
        service = res.service;
        if (!res.live) {
          live = false;
          break;
        }
        for (const [a, b, t] of res.pairs) sec.set(`${a}>${b}`, t);
        failed += res.failed;
        error ??= res.error;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      setTravel({ key, live, sec, service, failed, error });
      setTravelProgress(null);
      travelBusy.current = false;
    }
  }

  function openPlan() {
    setTab("plan");
    void loadTravel(chosen);
  }

  // 배차 계획 (배차 계획 탭을 열고 이동 시간표를 받은 뒤 계산)
  const plan = useMemo(
    () =>
      tab === "plan" && chosen.length > 0 && travelReady
        ? buildPlan({ stops: chosen, drivers, rules: { tripsPerTruck, reloadMin, endMin: toMinutes(endTime) }, maxStops, departMin, isUrgent: (id) => !!urgency[id]?.urgent, travelSec })
        : null,
    [tab, chosen, drivers, tripsPerTruck, reloadMin, endTime, maxStops, departMin, urgency, travelReady, travelSec],
  );

  function resetResult() {
    setRouted(null);
    setSaving(null);
    setUnassigned([]);
    setApproved(false);
    setFocusId(null);
  }

  function setDrivers(next: Driver[]) {
    setDriversState(next);
    saveDrivers(next);
    resetResult();
  }

  // 오늘 기사 수는 추천 인원에 자동으로 맞춘다 (모자라면 켜거나 더하고, 남으면 권역이 덜 맞는 기사부터 끈다).
  // 담당자가 그 날짜에 기사를 직접 바꾸면 그날은 덮어쓰지 않는다. 날짜가 바뀌면 다시 맞춘다.
  const [driversTouchedOn, setDriversTouchedOn] = useState<string | null>(null);
  const lastFit = useRef("");
  useEffect(() => {
    if (!plan || !deliveryDate || driversTouchedOn === deliveryDate) return;
    const need = plan.recommend.drivers;
    const key = `${deliveryDate}|${need}|${plan.trips.map((t) => t.regionId).join()}`;
    if (lastFit.current === key) return;
    lastFit.current = key;
    if (drivers.filter((d) => d.active).length === need) return;
    const next = fitDrivers(drivers, need, plan.trips.map((t) => t.regionId));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 계획이 나온 뒤에야 추천 인원을 안다
    setDriversState(next);
    saveDrivers(next);
  }, [plan, deliveryDate, driversTouchedOn, drivers]);

  /** [추천 인원에 맞추기]: 다시 자동으로 맞추는 상태로 돌린다 */
  function autoFitDrivers() {
    if (!plan) return;
    setDriversTouchedOn(null);
    lastFit.current = "";
    setDrivers(fitDrivers(drivers, plan.recommend.drivers, plan.trips.map((t) => t.regionId)));
  }

  /** 화면에서 담당자가 기사를 바꿀 때 */
  function editDrivers(next: Driver[]) {
    setDriversTouchedOn(deliveryDate || null);
    setDrivers(next);
  }

  /** 배차 날짜에 넣기 / 빼기 (date = null 이면 대기 목록으로) */
  function setDateFor(list: Stop[], date: string | null) {
    setDates((prev) => {
      const next = withStopDate(prev, list, date);
      saveConfirmations(next);
      return next;
    });
    resetResult();
  }

  // 배차 날짜를 먼저 고르고 엑셀을 올린다: 읽기 → 아파트별로 묶기 → 그 날짜로 확정된 곳은 바로 배차 목록 → 주소를 좌표로
  async function onUpload(file: File) {
    if (!deliveryDate) {
      setError("먼저 배차 날짜를 고르세요.");
      return;
    }
    setError(null);
    setBusy("엑셀 읽는 중…");
    resetResult();
    setTab("list");
    const fd = new FormData();
    fd.set("file", file);
    const res = await parseUpload(fd);
    if ("error" in res) {
      setError(res.error);
      setBusy(null);
      return;
    }
    const built = groupStops(res.rows).map((s) => withWindow(s, savedWindows));
    // 엑셀에 확정 배송일이 적힌 곳은 그 날짜 배차 목록에 바로 넣는다 (고른 날짜면 지금 화면의 배차 목록).
    // 나머지는 대기 목록에서 클릭으로 넣는다.
    const auto = built.filter((s) => s.sheetDate);
    const autoToday = auto.filter((s) => s.sheetDate === deliveryDate).length;
    if (auto.length) {
      setDates((prev) => {
        let next = prev;
        for (const d of [...new Set(auto.map((s) => s.sheetDate!))]) next = withStopDate(next, auto.filter((s) => s.sheetDate === d), d);
        saveConfirmations(next);
        return next;
      });
    }
    setSheet({
      fileName: file.name,
      sheetName: res.sheetName,
      rowCount: res.rows.length,
      hasOrderedMarks: res.hasOrderedMarks,
      missingColumns: res.missingColumns,
      dateColumn: res.deliveryDateColumn,
      autoToday,
      autoOther: auto.length - autoToday,
      forDate: deliveryDate,
      timeColumn: res.timeColumn,
      windowCount: built.filter((s) => s.sheetWindow).length,
    });
    setOrderedOnly(res.hasOrderedMarks);
    setStops(built);
    setBusy(null);
    await geocodeAll(built);
  }

  async function geocodeAll(list: Stop[]) {
    const targets = [...new Set(list.filter((s) => !s.issues.includes("no-address") && !s.issues.includes("out-of-area")).map((s) => s.address))];
    setGeo({ done: 0, total: targets.length, service: "", storable: false, failed: 0, apiError: null });
    let done = 0;
    let failed = 0;
    for (const part of chunk(targets, GEOCODE_CHUNK)) {
      const res = await geocodeAddresses(part);
      const byAddr = new Map(res.items.map((i) => [i.address, i]));
      setStops((prev) => prev.map((s) => (byAddr.has(s.address) ? applyGeocode(s, byAddr.get(s.address)!) : s)));
      done += part.length;
      failed += res.items.filter((i) => !i.coord).length;
      const apiError = res.items.find((i) => i.error)?.error ?? null;
      setGeo((g) => ({ done, total: targets.length, service: res.service, storable: res.storable, failed, apiError: g?.apiError ?? apiError }));
    }
  }

  // 확인 필요에서 [반영]
  async function applyFix(stopId: string, fix: StopFix) {
    const s = stopById[stopId];
    if (!s) return;
    let next: Stop = {
      ...s,
      address: fix.address,
      unloadMethod: fix.unloadMethod,
      weightKg: fix.weightKg ?? s.weightKg,
      weightFixed: fix.weightKg != null ? true : s.weightFixed,
      regionId: fix.regionId ?? s.regionId,
      regionFixed: fix.regionId != null,
    };
    next.issues = findIssues({ ...next, geocoded: false, coord: null });
    const needsGeo = !next.issues.includes("no-address") && (fix.address !== s.address || !s.coord);
    if (needsGeo) {
      const res = await geocodeAddresses([fix.address]);
      next = applyGeocode(next, res.items[0]);
    } else {
      next.issues = findIssues(next);
    }
    setStops((prev) => prev.map((x) => (x.id === stopId ? next : x)));
    resetResult();
  }

  /** 약속 시간대 바꾸기. null 이면 직접 정한 값을 지우고 엑셀·메모 값으로 */
  function setWindow(id: string, w: TimeWindow | null) {
    const s = stopById[id];
    if (!s) return;
    const next = setSavedWindow(savedWindows, s, w);
    setSavedWindows(next);
    saveWindows(next);
    setStops((prev) => prev.map((x) => (x.id === id ? withWindow(x, next) : x)));
    resetResult();
  }

  function setUnload(id: string, minutes: number) {
    setStops((prev) => prev.map((s) => (s.id === id ? { ...s, unloadMin: minutes } : s)));
    setApproved(false);
  }

  async function runDispatch(selection: Stop[], lockList: LockedTrip[] = dayLocks) {
    setError(null);
    setApproved(false);
    setFocusId(null);
    // 확정한 노선은 그대로 두고, 나머지 배송지만 다시 묶는다 (_lib/locks.ts)
    const lockRes = resolveLocks(lockList, selection);
    const lockedTrips = lockRes.trips;
    if (lockRes.dropped > 0) updateDayLocks(lockRes.kept);
    setLockDropped(lockRes.dropped);
    const free = remainingStops(selection, lockedTrips);
    const best = planVehicles(free, { depot: DEPOT.coord, maxStops });
    const base = planVehicles(free, { depot: DEPOT.coord, maxStops, optimize: false });
    setSaving({ vehicles: base.vehicles.length - best.vehicles.length, km: Math.round((base.totalLengthM - best.totalLengthM) / 1000), baseVehicles: base.vehicles.length });
    if (best.vehicles.length === 0 && lockedTrips.length === 0) {
      setRouted(null);
      return;
    }
    const byId = Object.fromEntries(selection.map((s) => [s.id, s]));
    const rules = { tripsPerTruck, reloadMin, endMin: toMinutes(endTime) };
    // 오늘 나오는 기사 + 확정 노선의 기사 (꺼 두었거나 목록에서 지웠어도 확정 노선은 그 기사가 간다)
    const active: Driver[] = drivers.filter((d) => d.active || lockedTrips.some((t) => t.truckId === d.id));
    for (const t of lockedTrips) {
      if (!active.some((d) => d.id === t.truckId)) active.push({ id: t.truckId, name: t.driverName, capacityKg: t.capacityKg, regions: [], active: true });
    }
    // 배차 계획 탭과 같은 노선 (기사 차 톤수에 맞춰 권역별 한도를 고른 것)
    const trips = free.length > 0 ? buildPlan({ stops: free, drivers, rules, maxStops, departMin, isUrgent: (id) => !!urgency[id]?.urgent, travelSec }).trips : [];

    // 1) 노선마다 실제 길을 먼저 받는다. 노선 길은 어느 기사가 가든 같다.
    //    TMAP 이면 화물차 기준(차 톤수로 크기). 약속 시간이 없는 노선은 방문 순서도 TMAP 이 정한다.
    //    확정 노선은 순서를 바꾸지 않고 길만 새로 받는다 (경로는 저장하지 않으므로).
    const hasWindow = (v: PlannedVehicle) => v.stops.some((s) => byId[s.stopId].timeWindow && (byId[s.stopId].timeWindow!.from != null || byId[s.stopId].timeWindow!.to != null));
    const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const startAt = deliveryDate ? `${deliveryDate}T${hh(departMin)}:00+09:00` : undefined;
    const lockedIds = new Set(lockedTrips.map((t) => t.id));
    const requests = [...lockedTrips, ...trips].map((v) => ({
      id: v.id,
      points: [DEPOT.coord, ...v.stops.map((s) => byId[s.stopId].coord!), DEPOT.coord],
      stopIds: v.stops.map((s) => s.stopId),
      capacityKg: v.capacityKg ?? (v.type === "5톤" ? 5000 : 4500),
      keepOrder: lockedIds.has(v.id) || hasWindow(v),
      startAt,
    }));
    const routes = new Map<string, Awaited<ReturnType<typeof routeVehicles>>["routes"][number]>();
    let service = "";
    let done = 0;
    for (const part of chunk(requests, ROUTE_CHUNK)) {
      setRouteProgress(`노선 계산 중… ${done}/${requests.length}노선`);
      const res = await routeVehicles(part);
      service = res.service;
      for (const r of res.routes) routes.set(r.id, r);
      done += part.length;
    }

    // TMAP 이 방문 순서를 바꿨으면 그 순서로 (화물차 기준). 확정 노선은 그대로.
    for (let i = 0; i < trips.length; i++) {
      const order = routes.get(trips[i].id)?.order;
      if (!order) continue;
      const byStop = new Map(trips[i].stops.map((s) => [s.stopId, s]));
      const stops = order.map((id) => byStop.get(id)).filter((x): x is PlannedVehicle["stops"][number] => !!x);
      if (stops.length === trips[i].stops.length) trips[i] = { ...trips[i], stops };
    }
    // 화물차 경로가 승용차 기준 예상(이동 시간표)보다 30% 넘게 길면 표시
    const detourOf = (v: PlannedVehicle, legs: { durationMin: number }[]) => {
      if (!travelSec) return undefined;
      const pts = [DEPOT.coord, ...v.stops.map((s) => byId[s.stopId].coord!), DEPOT.coord];
      let car = 0;
      for (let i = 1; i < pts.length; i++) car += travelSec(pts[i - 1], pts[i]);
      const truck = legs.reduce((sum, l) => sum + l.durationMin * 60, 0);
      const pct = car > 0 ? Math.round((truck / car - 1) * 100) : 0;
      return pct > 30 ? pct : undefined;
    };

    // 2) 실제 걸리는 시간으로 기사와 노선 순서를 정한다 (긴급 노선 먼저, 마감 안에 돌아오게).
    //    약속 시간대가 있으면 기다리는 시간까지 넣어 계산하고, 약속에 늦는 기사는 뒤로 친다.
    const unloadsOf = (v: PlannedVehicle) => v.stops.map((s) => byId[s.stopId].unloadMin ?? 30);
    const tl = (v: PlannedVehicle, start: number) => timeline(start, routes.get(v.id)!.legs, unloadsOf(v), v.stops.map((s) => byId[s.stopId].timeWindow));
    // 확정 노선이 있는 기사는 그 노선들이 끝나고 돌아온 뒤부터 새 노선을 받는다
    const lockedById = Object.fromEntries(lockedTrips.map((t) => [t.id, t]));
    const lockedDepart = tripDepartures(lockedTrips, departMin, reloadMin, (id, dep) => tl(lockedById[id], dep).back);
    const taken: Record<string, { trips: number; endMin: number }> = {};
    for (const t of lockedTrips) {
      const back = tl(t, lockedDepart[t.id]).back;
      if (!taken[t.truckId] || t.tripNo > taken[t.truckId].trips) taken[t.truckId] = { trips: t.tripNo, endMin: back };
    }
    const asg = assignTripsUrgentIfShort(trips, active, rules, {
      departMin,
      durationOf: (v, start) => tl(v, start).back - start,
      urgentCount: (v) => v.stops.filter((s) => urgency[s.stopId]?.urgent).length,
      windowOf: (v) => tripWindow(v, byId),
      windowCost: (v, start) => windowCostOf(tl(v, start)),
      taken,
    });
    const toRouted = (v: PlannedVehicle, a: { truckId: string; name: string; capacityKg: number; tripNo: number }, locked: boolean): RoutedVehicle => {
      const r = routes.get(v.id)!;
      return {
        ...v,
        id: `${a.name} · ${a.tripNo}노선`,
        type: tonLabel(a.capacityKg),
        truckId: a.truckId,
        driverName: a.name,
        capacityKg: a.capacityKg,
        tripNo: a.tripNo,
        legs: r.legs,
        path: r.path,
        source: r.source,
        error: r.error,
        truckDetourPct: r.source === "tmap" ? detourOf(v, r.legs) : undefined,
        locked,
      };
    };
    const truckOrder = (id?: string) => asg.trucks.findIndex((k) => k.id === id);
    const out: RoutedVehicle[] = [
      ...lockedTrips.map((v) =>
        toRouted(v, { truckId: v.truckId, name: drivers.find((d) => d.id === v.truckId)?.name ?? v.driverName, capacityKg: v.capacityKg, tripNo: v.tripNo }, true),
      ),
      ...trips.filter((v) => asg.byTrip[v.id]).map((v) => toRouted(v, asg.byTrip[v.id], false)),
    ].sort((a, b) => truckOrder(a.truckId) - truckOrder(b.truckId) || a.tripNo! - b.tripNo!);
    setUnassigned(
      asg.unassigned.map((u) => {
        const v = trips.find((x) => x.id === u.tripId)!;
        return { ...u, regionId: v.regionId, loadKg: v.loadKg, stopIds: v.stops.map((s) => s.stopId) };
      }),
    );
    setRouteProgress(null);
    setRouteService(service);
    setRouted(out);
    setTab("result");
  }

  /** 그날 확정 노선을 바꾸고 이 브라우저에 저장한다 */
  function updateDayLocks(list: LockedTrip[]): LockedTrip[] {
    const date = deliveryDate;
    setLocks((prev) => {
      const next = { ...prev, [date]: list };
      if (list.length === 0) delete next[date];
      saveLocks(next);
      return next;
    });
    return list;
  }

  // 결과에서 [확정] / [확정 풀기]: 다시 배차하지 않고 표시만 바꾼다.
  function toggleLock(v: RoutedVehicle) {
    if (!routed || !v.truckId || v.tripNo == null) return;
    const next = v.locked ? unlockTrip(dayLocks, v.truckId, v.tripNo) : lockTrip(dayLocks, routed, v, stopById);
    updateDayLocks(next);
    setRouted(routed.map((x) => ({ ...x, locked: isLocked(next, x.truckId, x.tripNo) })));
  }

  // 결과에서 [제외]: 아파트가 안 된다고 하면 이 날 목록에서 빼고 남은 곳으로 다시 배차한다.
  // 확정 노선에 있는 곳이면 먼저 묻고, 그 노선(과 같은 기사의 뒤 노선) 확정을 푼다.
  async function excludeAndRerun(stopId: string) {
    const s = stopById[stopId];
    if (!s) return;
    let lockList = dayLocks;
    const lock = lockOfStop(lockList, s);
    if (lock) {
      const ok = window.confirm(`${s.apartment}은(는) 확정한 노선(${lock.driverName} · ${lock.tripNo}노선)에 있습니다.\n\n이 노선과 이 기사의 뒤 노선 확정을 풀고 뺄까요?`);
      if (!ok) return;
      lockList = updateDayLocks(unlockTrip(lockList, lock.truckId, lock.tripNo));
    }
    const next = withStopDate(dates, [s], null);
    setDates(next);
    saveConfirmations(next);
    await runDispatch(readyStops.filter((x) => confirmedDateOf(x, next) === deliveryDate), lockList);
  }

  // 노선별 출발 시각: 같은 기사의 2노선은 1노선이 돌아와 다시 실은 뒤 출발
  const departOf = useMemo(() => {
    if (!routed) return {} as Record<string, number>;
    const byId = Object.fromEntries(routed.map((v) => [v.id, v]));
    return tripDepartures(routed, departMin, reloadMin, (id, dep) => {
      const v = byId[id];
      return timeline(dep, v.legs, v.stops.map((s) => stopById[s.stopId]?.unloadMin ?? 30), v.stops.map((s) => stopById[s.stopId]?.timeWindow)).back;
    });
  }, [routed, departMin, reloadMin, stopById]);
  const truckCount = routed ? new Set(routed.map((v) => v.truckId ?? v.id)).size : 0;
  // 약속 시간에 늦는 곳
  const lateStops = useMemo(() => {
    if (!routed) return 0;
    let n = 0;
    for (const v of routed) {
      const t = timeline(departOf[v.id] ?? departMin, v.legs, v.stops.map((s) => stopById[s.stopId]?.unloadMin ?? 30), v.stops.map((s) => stopById[s.stopId]?.timeWindow));
      n += t.late.filter((x) => x > 0).length;
    }
    return n;
  }, [routed, departOf, departMin, stopById]);

  function approve() {
    if (!routed) return;
    const ok = window.confirm(
      `${deliveryDate} (${weekday}) 배차를 이대로 진행할까요?\n\n기사 ${truckCount}명 · 노선 ${routed.length}개 · 배송지 ${chosen.length}곳 · 총 ${formatKg(chosenKg)}\n\n승인하면 출고지시서를 출력할 수 있습니다. (모의: 기사·아파트 안내는 보내지 않습니다)`,
    );
    if (ok) setApproved(true);
  }

  function printReleaseOrders(vehicles: RoutedVehicle[]) {
    const w = window.open("", "_blank");
    if (!w) {
      setError("팝업이 차단됐습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
      return;
    }
    w.document.write(releaseOrderHtml({ deliveryDate, weekday, departOf, vehicles, stopById }));
    w.document.close();
  }

  const tabs: { id: Tab; label: string; count: string; cls: string }[] = [
    { id: "list", label: "3. 배차 목록", count: loading ? "-" : `${chosen.length}곳`, cls: chosen.length ? badge.info : badge.neutral },
    // 주소를 못 찾은 곳: 대기 목록에 안 들어가므로 바로 옆에 두어 놓치지 않게 한다
    { id: "issues", label: "4. 확인 필요 주소", count: loading ? "-" : `${issueStops.length}곳`, cls: !loading && issueStops.length ? badge.issue : badge.neutral },
    { id: "plan", label: "5. 배차 계획", count: chosen.length ? formatKg(chosenKg) : "-", cls: badge.neutral },
    { id: "result", label: "6. 배차 결과", count: routed ? `기사 ${truckCount}명` : "-", cls: routed ? badge.ok : badge.neutral },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. 배차 날짜: 먼저 고른다. 그래야 엑셀에 그 날짜로 확정된 곳을 바로 배차 목록에 넣을 수 있다. */}
      <section className={`flex flex-wrap items-center gap-2 rounded-xl bg-white px-5 py-3 ${deliveryDate ? "border border-line" : "border-2 border-brand-sky"}`}>
        <b className="mr-1 text-[14px] text-ink">1. 배차 날짜</b>
        <label className="flex items-center gap-1.5 rounded-lg border-2 border-dashed border-brand-sky px-2.5 py-1 text-[13px] font-semibold text-brand-navy">
          {dateTabs.length ? "다른 날짜" : "날짜 고르기"}
          <input
            type="date"
            className="rounded-md border border-line px-2 py-0.5 text-[13px]"
            value=""
            min={today}
            onChange={(e) => {
              if (e.target.value) {
                setDeliveryDate(e.target.value);
                setError(null);
                resetResult();
              }
            }}
            aria-label="배차 날짜 고르기"
          />
        </label>
        {!deliveryDate && <span className="text-[12.5px] text-muted">배송할 날짜를 먼저 고르세요. 그다음 엑셀을 올리면 그 날짜로 확정된 곳이 바로 배차 목록에 들어갑니다.</span>}
        {dateTabs.map((d) => {
          const on = d.date === deliveryDate;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => {
                setDeliveryDate(d.date);
                resetResult();
              }}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-left text-[13px] ${
                on ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink hover:border-brand-sky"
              }`}
            >
              <b>{dayLabel(d.date)}</b>
              {sheet && <span className={on ? "ml-1.5 text-white/80" : "ml-1.5 text-muted"}>{loading ? "확인 중" : d.count ? `${d.count}곳 · ${formatKg(d.kg)}` : "비어 있음"}</span>}
            </button>
          );
        })}
        {sheet && deliveryDate && chosen.length + datedIssueStops.length > 0 && (
          <button
            type="button"
            className={`${btn.small} ml-auto`}
            onClick={() => {
              if (window.confirm(`${dayLabel(deliveryDate)} 배차 목록 ${chosen.length + datedIssueStops.length}곳을 모두 대기 목록으로 돌릴까요?`)) {
                setDateFor([...chosen, ...datedIssueStops], null);
              }
            }}
          >
            {dayLabel(deliveryDate)} 목록 비우기
          </button>
        )}
      </section>

      {/* 2. 접수내역 엑셀: 날짜를 고른 뒤에만 올릴 수 있다. */}
      <section className={`rounded-xl border border-line bg-white px-5 py-4 ${deliveryDate ? "" : "opacity-60"}`}>
        <div className="flex flex-wrap items-center gap-3">
          <b className="text-[14px] text-ink">2. 접수내역</b>
          <label
            className={`${btn.primary} inline-flex items-center ${!deliveryDate || busy || geocoding ? "pointer-events-none opacity-40" : ""}`}
            title={!deliveryDate ? "먼저 배차 날짜를 고르세요" : undefined}
          >
            {sheet ? "다른 엑셀 올리기" : "엑셀 올리기"}
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              disabled={!deliveryDate || !!busy || geocoding}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onUpload(f);
                e.target.value = "";
              }}
            />
          </label>
          {sheet ? (
            <span className="text-[13px] text-ink">
              <b>{sheet.fileName}</b> · 견적 {sheet.rowCount}건 → 배송지 {stops.length}곳
            </span>
          ) : (
            <span className="text-[13px] text-muted">
              {deliveryDate ? "구글 시트에서 [파일 → 다운로드 → Microsoft Excel]로 받은 접수내역을 올리세요." : "위에서 배차 날짜를 먼저 고르면 올릴 수 있습니다."}
            </span>
          )}
        </div>

        {busy && <p className="mt-2 text-[13px] font-semibold text-brand-navy">{busy}</p>}
        {error && <p className="mt-2 text-[13px] font-semibold text-[#b42318]">{error}</p>}

        {sheet && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
            {loading ? (
              <span className="flex items-center gap-2 font-semibold text-brand-navy">
                주소를 위치로 바꾸는 중… {geo?.done ?? 0}/{geo?.total ?? "-"}
                <span className="h-1.5 w-40 overflow-hidden rounded-full bg-line">
                  <span className="block h-full bg-brand-sky transition-all" style={{ width: `${geo?.total ? (geo.done / geo.total) * 100 : 0}%` }} />
                </span>
                <span className="font-normal text-muted">끝나면 목록이 한 번에 나옵니다 (약 1분)</span>
              </span>
            ) : (
              <span className={badge.neutral}>
                위치 확인 {geo?.done}/{geo?.total} · 대기 {waiting.length}곳
              </span>
            )}
            {!loading && urgentWaiting > 0 && <span className={badge.blocked}>긴급 {urgentWaiting}곳 (발주 후 {URGENT_DAYS}일 지남)</span>}
            {!loading && stops.length > 0 && orderBasis === "접수일" && (
              <span className={badge.neutral} title="긴급은 발주일부터 10일이 지난 곳입니다. 엑셀에 '발주일' 칸이 있어야 판정합니다.">발주일 칸 없음 · 긴급 판정 안 함</span>
            )}
            {!loading && issueStops.length > 0 && (
              <button type="button" className={`${badge.issue} cursor-pointer underline`} onClick={() => setTab("issues")}>
                확인 필요 {issueStops.length}곳
              </button>
            )}
            {sheet.hasOrderedMarks ? (
              <label className="flex items-center gap-1.5 text-muted">
                <input type="checkbox" className="size-4 accent-brand-navy" checked={useOrdered} onChange={(e) => setOrderedOnly(e.target.checked)} />
                발주된 건만
              </label>
            ) : (
              <span className="text-faint">· 엑셀 &lsquo;발주&rsquo; 칸이 비어 있어 모든 견적을 대기 목록에 보여 줍니다</span>
            )}
            {sheet.dateColumn ? (
              <span className={badge.ok}>
                엑셀 &lsquo;{sheet.dateColumn}&rsquo; 칸: {dayLabel(sheet.forDate)} {sheet.autoToday}곳은 배차 목록에 바로 넣음
                {sheet.autoOther > 0 && ` · 다른 날짜 ${sheet.autoOther}곳은 그 날짜 목록에`}
              </span>
            ) : (
              <span className="text-faint">· 확정 배송일 칸(납품요청일·배송일 등)이 없어 모두 대기 목록에서 고릅니다</span>
            )}
            {sheet.timeColumn ? (
              <span className={badge.info}>
                약속 시간: 엑셀 &lsquo;{sheet.timeColumn}&rsquo; 칸·메모에서 {sheet.windowCount}곳 읽음
              </span>
            ) : sheet.windowCount > 0 ? (
              <span className={badge.info}>약속 시간: 시간 칸이 없어 메모에서 {sheet.windowCount}곳 읽음</span>
            ) : (
              <span className="text-faint">· 약속 시간 칸이 없습니다. 배차 목록에서 [시간 정하기]로 정하세요</span>
            )}
            {sheet.missingColumns.length > 0 && <span className="text-[#b42318]">못 찾은 칸: {sheet.missingColumns.join(", ")}</span>}
            {geo?.apiError && <span className="text-[#b42318]">{geo.apiError}</span>}
          </div>
        )}
      </section>

      {sheet && (
        <>

          {/* 탭 */}
          <div role="tablist" aria-label="배차 단계" className="flex flex-wrap gap-1 border-b border-line">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => (t.id === "plan" ? openPlan() : setTab(t.id))}
                className={`-mb-px flex cursor-pointer items-center gap-2 rounded-t-lg border px-4 py-2.5 text-[14px] font-bold focus-visible:outline-3 focus-visible:outline-brand-sky ${
                  tab === t.id ? "border-line border-b-white bg-white text-brand-navy" : "border-transparent text-muted hover:text-brand-navy"
                }`}
              >
                {t.label}
                <span className={t.cls}>{t.count}</span>
              </button>
            ))}
          </div>

          {tab === "list" && (
            <>
              <ListBuilder
                waiting={loading ? [] : waiting}
                picked={loading ? [] : chosen}
                dateLabel={dayLabel(deliveryDate)}
                checks={checks}
                urgency={urgency}
                orderDateOf={(s) => orderDate[s.id] ?? ""}
                orderBasis={orderBasis}
                locked={loading}
                noDate={!deliveryDate}
                onAdd={(list) => deliveryDate && setDateFor(list, deliveryDate)}
                onRemove={(list) => setDateFor(list, null)}
                onUnloadChange={setUnload}
                onWindowChange={setWindow}
              />
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-5 py-3">
                <span className="text-[13.5px]">
                  <b>{dayLabel(deliveryDate)}</b> 배차 목록 <b>{chosen.length}곳 · {formatKg(chosenKg)}</b>
                </span>
                {datedIssueStops.length > 0 && (
                  <button type="button" className={`${badge.issue} cursor-pointer underline`} onClick={() => setTab("issues")}>
                    목록에 넣었지만 확인 필요라 빠진 곳 {datedIssueStops.length}곳
                  </button>
                )}
                <button type="button" className={`${btn.primary} ml-auto`} disabled={!deliveryDate || chosen.length === 0 || geocoding} onClick={openPlan}>
                  다음: 배차 계획 →
                </button>
              </div>
            </>
          )}

          {tab === "plan" && chosen.length === 0 && (
            <p className="rounded-xl border border-dashed border-line bg-white px-5 py-10 text-center text-[13px] text-muted">
              {deliveryDate ? `[3. 배차 목록]에서 ${dayLabel(deliveryDate)}에 배송할 곳을 넣으면` : "배차 날짜를 고르고 그 날짜에 배송할 곳을 넣으면"} 권역별 합계와 추천 배차가 여기 나옵니다.
            </p>
          )}
          {tab === "plan" && chosen.length > 0 && !plan && (
            <div className="rounded-xl border border-dashed border-line bg-white px-5 py-10 text-center text-[13px] text-muted">
              {travelProgress ? (
                <b className="text-brand-navy">{travelProgress}</b>
              ) : (
                <button type="button" className={btn.primary} onClick={() => void loadTravel(chosen)}>
                  실제 이동 시간 받고 계획 보기
                </button>
              )}
              <p className="mt-2">창고 ↔ 배송지, 같은 권역 배송지끼리 차로 걸리는 시간(실시간 교통)을 받아 노선을 묶습니다. 10~30초 걸립니다.</p>
            </div>
          )}
          {tab === "plan" && plan && travel && (
            <p className="-mb-2 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              {travel.live ? (
                <>
                  <span className={badge.ok}>실제 이동 시간 기준</span>
                  {travel.service}로 받은 차 이동 시간으로 노선을 묶고 순서를 정했습니다 (같은 권역끼리만).
                  {travel.failed > 0 && ` 못 받은 ${travel.failed}구간은 직선 거리로 어림.`}
                  {travel.error && <span className="text-[#b42318]">{travel.error}</span>}
                </>
              ) : (
                <>
                  <span className={badge.neutral}>직선 거리 어림</span>
                  길찾기를 쓰지 않는 설정이라 직선 거리 × 1.5배로 어림했습니다.
                </>
              )}
            </p>
          )}
          {tab === "plan" && plan && (
            <PlanView
              plan={plan}
              stopById={stopById}
              dateLabel={dayLabel(deliveryDate)}
              departTime={departTime}
              onDepartTime={(x) => {
                setDepartTime(x);
                resetResult();
              }}
              drivers={drivers}
              onDriversChange={editDrivers}
              onAutoFit={autoFitDrivers}
              autoFit={driversTouchedOn !== deliveryDate}
              maxStops={maxStops}
              onMaxStops={(n) => {
                setMaxStops(n);
                resetResult();
              }}
              tripsPerTruck={tripsPerTruck}
              onTripsPerTruck={(n) => {
                setTripsPerTruck(n);
                resetResult();
              }}
              reloadMin={reloadMin}
              onReloadMin={setReloadMin}
              endTime={endTime}
              onEndTime={(x) => {
                setEndTime(x);
                resetResult();
              }}
              onRun={() => void runDispatch(chosen)}
              running={routeProgress}
            />
          )}

          {tab === "result" && !routed && (
            <p className="rounded-xl border border-dashed border-line bg-white px-5 py-10 text-center text-[13px] text-muted">
              [5. 배차 계획]에서 [이 계획으로 배차]를 누르면 결과가 여기 나옵니다.
            </p>
          )}
          {tab === "result" && routed && (
            <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
              <h2 className={sectionTitle}>
                {dayLabel(deliveryDate)} 배차 결과
                <span className={badge.info}>
                  기사 {truckCount}명 · 노선 {routed.length}개
                </span>
                {unassigned.length > 0 && <span className={badge.issue}>못 보낸 노선 {unassigned.length}개</span>}
                {routed.some((v) => v.locked) && <span className={badge.ok}>확정 노선 {routed.filter((v) => v.locked).length}개</span>}
                {lateStops > 0 && <span className={badge.blocked}>약속 시간 못 맞춤 {lateStops}곳</span>}
                <span className={badge.neutral}>{routeService}</span>
                {routed.some((v) => v.error) && <span className={badge.differ}>일부 노선 길찾기 실패 → 직선 추정</span>}
                {saving && (saving.vehicles > 0 || saving.km > 0) && (
                  <span className={badge.ok} title="창고에서 먼 곳부터 채우는 기본 방식과 비교 (직선 거리 기준)">
                    동선 최적화: 노선 {saving.vehicles}개 · {saving.km}km 줄임
                  </span>
                )}
              </h2>
              <p className="mb-3 text-[12.5px] text-muted">
                첫 노선 {departTime} 출발, 다음 노선은 창고 복귀 후 상차 {reloadMin}분 뒤 출발. 안 되는 아파트는 [제외]를 누르면 이 날 목록에서 빼고 다시 배차합니다. 전화로 확인한 노선은 [확정]하면 다시 배차해도 그대로 남습니다 (2노선을 확정하면 그 기사의 1노선도 같이 확정).
                {routed.some((v) => v.source === "kakao") && " 교통은 지금 시점 기준입니다."}
                {routed.some((v) => v.source === "tmap") && " 경로·순서·도착 예정은 화물차(차 톤수 크기) 기준, 출발 예정 시각의 교통 예측입니다. 약속 시간이 있는 노선은 순서를 바꾸지 않습니다."}
              </p>
              <div className="mb-3">
                <ParallelRecordButton
                  date={deliveryDate}
                  stops={chosen.length}
                  routes={routed.length}
                  km={routed.reduce((sum, v) => sum + v.legs.reduce((m, l) => m + l.distanceM, 0), 0) / 1000}
                />
              </div>
              {lockDropped > 0 && (
                <p className="mb-3 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-[12.5px] text-[#8a5a00]">
                  확정했던 노선 {lockDropped}개는 배송지가 이 날 목록에서 빠져 확정을 풀고 다시 배차했습니다.
                </p>
              )}
              {unassigned.length > 0 && (
                <div className="mb-3 rounded-lg border border-[#f3b4b4] bg-[#fdecec] px-4 py-3 text-[13px] text-[#8f1d1d]">
                  <b>못 보낸 노선 {unassigned.length}개</b> — 기사 수·하루 노선 수·복귀 마감이 모자랍니다 (긴급이 없는 노선부터 남김). 배차 계획에서 기사를 늘리거나 아래 아파트를 다른 날로 옮기세요.
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {unassigned.map((u) => (
                      <li key={u.tripId} className="flex flex-wrap items-center gap-2">
                        <span className={badge.blocked}>{u.reason}</span>
                        <span>
                          {REGION_BY_ID[u.regionId]?.name} · {formatKg(u.loadKg)} · {u.stopIds.map((id) => stopById[id]?.apartment).join(", ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ResultView
                vehicles={routed}
                stopById={stopById}
                departOf={departOf}
                urgentOf={(id) => !!urgency[id]?.urgent}
                focusId={focusId}
                onFocus={setFocusId}
                onExclude={(id) => void excludeAndRerun(id)}
                onToggleLock={toggleLock}
                approved={approved}
                endMin={toMinutes(endTime)}
              />
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-canvas px-4 py-3">
                <span className={badge.differ}>모의</span>
                <span className="text-[13px] text-muted">기사·아파트 안내와 창고 팩스는 보내지 않습니다.</span>
                {!approved ? (
                  <button type="button" className={`${btn.primary} ml-auto`} onClick={approve}>
                    승인 (이대로 진행)
                  </button>
                ) : (
                  <span className="ml-auto flex flex-wrap items-center gap-2">
                    <span className={badge.ok}>승인됨</span>
                    <button type="button" className={btn.secondary} onClick={() => printReleaseOrders(routed)}>
                      출고지시서 전체 출력
                    </button>
                    {focusId && (
                      <button type="button" className={btn.secondary} onClick={() => printReleaseOrders(routed.filter((v) => v.id === focusId))}>
                        {focusId}만 출력
                      </button>
                    )}
                    <button type="button" className={btn.small} onClick={() => setApproved(false)}>
                      승인 취소
                    </button>
                  </span>
                )}
              </div>
            </section>
          )}

          {tab === "result" && routed && <FuelCostView vehicles={routed} />}
          {tab === "result" && routed && <FreightView vehicles={routed} stopById={stopById} />}

          {tab === "issues" && (
            <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
              <h2 className={sectionTitle}>
                확인 필요
                <span className={issueStops.length ? badge.issue : badge.ok}>{issueStops.length}곳</span>
              </h2>
              <p className="mb-2 text-[12.5px] text-muted">
                주소 없음, 위치 못 찾음, 톤백·리터 단위, 택배, 권역 밖(제주 등)은 배차에 넣을 수 없습니다. 고치고 [반영]을 누르면 대기 목록으로 돌아갑니다.
              </p>
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="확인 필요 권역">
                {[{ id: "", name: "전체", color: "" }, ...REGIONS, { id: "none", name: "권역 모름", color: "#adb5bd" }].map((r) => {
                  const n = r.id === "" ? issueStops.length : issueStops.filter((s) => (r.id === "none" ? !s.regionId || !REGION_BY_ID[s.regionId] : s.regionId === r.id)).length;
                  if (r.id !== "" && n === 0) return null;
                  const on = issueRegion === r.id;
                  return (
                    <button
                      key={r.id || "all"}
                      type="button"
                      onClick={() => setIssueRegion(on && r.id ? "" : r.id)}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-semibold ${
                        on ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink hover:border-brand-sky"
                      }`}
                    >
                      {r.color && <span className="size-2 rounded-full" style={{ background: r.color }} />}
                      {r.name} {n}
                    </button>
                  );
                })}
              </div>
              {loading && <p className="py-10 text-center text-[13px] text-muted">주소를 위치로 바꾸는 중입니다. 끝나면 확인할 곳이 한 번에 나옵니다.</p>}
              <IssueTable
                stops={loading ? [] : [...datedIssueStops, ...issueStops.filter((s) => !datedIssueStops.includes(s))].filter((s) =>
                  !issueRegion ? true : issueRegion === "none" ? !s.regionId || !REGION_BY_ID[s.regionId] : s.regionId === issueRegion,
                )}
                onApply={applyFix}
                confirmedLabel={(s) => {
                  const d = dateOf(s);
                  return d ? `${md(d)} 배차 목록에 있음` : null;
                }}
              />
            </section>
          )}
        </>
      )}

      {!sheet && !busy && (
        <div className="rounded-xl border border-dashed border-line bg-white px-6 py-10 text-center text-[13px] leading-relaxed text-muted">
          <b className="text-[14px] text-ink">{deliveryDate ? `${dayLabel(deliveryDate)} 배차: 이제 접수내역 엑셀을 올리세요.` : "먼저 1. 배차 날짜를 고르세요."}</b>
          <br />
          1. 배차 날짜 → 2. 엑셀 올리기 (그 날짜로 확정된 곳은 바로 배차 목록에) → 3. 나머지는 대기 목록에서 넣고 약속 시간 정하기 → 4. 권역별 합계·추천 기사 수 → 5. 노선·도착 시각 확인 → 승인 → 출고지시서
          <br />
          <span className="text-faint">출발지: {DEPOT.name} ({DEPOT.address})</span>
        </div>
      )}
    </div>
  );
}
