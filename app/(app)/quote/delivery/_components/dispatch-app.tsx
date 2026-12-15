"use client";

import { NOTICE_BOX } from "@/lib/shared/notice-style";
import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { DIALOG_OVERLAY, DIALOG_PANEL, DIALOG_PAD, DIALOG_TITLE } from "@/lib/shared/dialog-style";
import { tripLabel } from "../_lib/trip-label";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { mailReleaseOrder, checkMyExcel, clearDraft, clearMyExcel, confirmChanges, loadDraft, loadDraftList, saveDraft, geocodeAddresses, loadDepots, loadLineDepots, saveLineDepots, loadLockRows, loadMyExcel, saveLockRows, saveMyExcelView, loadChanges, loadDeliveryStore, loadHistory, parseUpload, routeVehicles, saveDeliveryStore, travelTimes, type GeocodeItem, type RouteResponse } from "../actions";
import { setSavedContact, withContact, type SavedContacts } from "../_lib/contacts";
import { setSavedGov, withGov, type SavedGov } from "../_lib/gov";
import { setSavedFix, withFix, type SavedFixes } from "../_lib/fixes";
import { autoFillLines, lineDepotOf, lineKey, mainDepotId, missingStops, setLineDepot, stopDepotIds, tripLoadItems, type LastDepots, type LineAuto, type LineDepotChange, type LineDepots } from "../_lib/line-depots";
import type { ParsedSheet } from "../_lib/excel";
import { minOfDay } from "../_lib/driver-core";
import type { ExcelView } from "../_lib/excel-db";
import type { Draft, DraftInfo, DraftResult, DraftSettings } from "../_lib/draft-db";
import { findAffected, type Affected } from "../_lib/outside";
import { mergeSheets, type MergeDiff } from "../_lib/merge-sheets";
import { borrowLocked, excelRowsToSave, lockedQuoteNos, type LockRows } from "../_lib/lock-rows";
import { byQuote, changeText, kindLabel, mustPull, type DeliveryChange } from "../_lib/changes";
import { loadLinkDates, loadOffice, makeDayLink, makeDriverLink, sendDayLink, cancelConfirmed, officeFinishAll } from "../link-actions";
import type { OfficeLinkView } from "../_lib/driver-view";
import { progressOf, sendStateOf, type LinkLite } from "../_lib/send-progress";
import { datesOf, diffStore, isEmptyChange, outsideChanges, outsideCount, takeFrom, toConfirmations, type OutsideChange, type StoreSnapshot } from "../_lib/store";
import { confirmedDateOf, stopKeys, withStopDate, type Confirmations } from "../_lib/confirmations";
import { DEFAULT_MAX_SPAN_KM, DEFAULT_MAX_STOPS, DEFAULT_UNLOAD_MIN, DEFAULT_TRIPS_PER_TRUCK, estimateLeg, isBigTruck, MAX_SPAN_KM, MIN_SPAN_KM, soloOf, soloOfTrip, fromMinutes, planVehicles, roadMinutes, timeline, toMinutes, type Rest, type RestSpot } from "../_lib/dispatch";
import { areaLabel } from "../_lib/address";
import { assignTripsUrgentIfShort, DEFAULT_DRIVERS, daySchedule, fitDrivers, tonLabel, type Driver, type TripSchedule } from "../_lib/fleet";
import { largestTruckFor, truckSizeOf, type TruckSize } from "../_lib/drivers";
import { checkNotes, weekdayName, type NoteCheck } from "../_lib/notes";
import { buildPlan, DRIVE_MARGIN, mergeSameDriver, reorderTrip, spanCheck, tripStartsOf, tripWindow, windowCostOf } from "../_lib/plan";
import { lateFixes } from "../_lib/late-fix";
import { DEPOT, REGION_BY_ID } from "../_lib/regions";
import { applyDepots, depotAt, depotTimes, type DepotAt } from "../_lib/depots";
import { releaseOrderHtml } from "../_lib/release-order";
import { addToTrip, moveInTrip, moveToTrip, reassignTrip } from "../_lib/edit";
import { distanceM } from "../_lib/geo";
import { cancelledDates, hasLive, isLocked, liveStops, lockOfStop, lockTrip, refreshLocks, remainingStops, resolveLocks, unlockTrip, type LockedTrip, type Locks } from "../_lib/locks";
import { findIssues, formatKg, groupStops } from "../_lib/stops";
import { setSavedWindow, windowLabel, withWindow, type SavedWindows, type TimeWindow } from "../_lib/time-window";
import { roadMFn, type TravelTable } from "../_lib/travel";
import type { LatLng, PlannedVehicle, RoutedVehicle, Stop } from "../_lib/types";
import { orderDateOf, URGENT_DAYS, urgencyOf, type Urgency } from "../_lib/urgency";
import { IssueTable, type StopFix } from "./issue-table";
import { DayCalendar, type DayMark } from "./day-calendar";
import { linkInput } from "../_lib/link-input";
import type { DeliveryMode } from "../_lib/sample-mode";
import { resetLocalOnce } from "../_lib/local-reset";
import { SendAction } from "./send-bar";
import { SendView } from "./send-view";
import { TimeWindowPicker } from "./time-window-picker";
import { ListBuilder } from "./list-builder";
import { PlanView } from "./plan-view";
import { ResultView } from "./result-view";
import { ReleaseDialog } from "./release-dialog";
import { buttonClass } from "@/lib/shared/button-style";
import { badge, btn, sectionTitle } from "./ui";
import { formatDate, formatDateTime, formatDateWeekday } from "@/lib/shared/date-format";
import { TAB_LIST, tabClass } from "@/lib/shared/tab-style";

/** 지하(독차)를 다른 곳과 섞으려 할 때 (3차 미팅: 지하는 묶음에서 뺀다) */
const SOLO_BLOCK = "지하(독차) · 관공서인 곳은 다른 곳과 한 운행에 못 실어요. 혼자 가는 운행으로 두세요.";
const GEOCODE_CHUNK = 60;
/** 주소 위치 찾기 한 묶음을 기다리는 최대 시간. 넘으면 그 묶음은 '좌표 못 찾음'으로 넘긴다 (멈추지 않게) */
const GEOCODE_TIMEOUT_MS = 90_000;

/** 걸린 시간 글자 (예: 1분 5초) */
const elapsedLabel = (ms: number) => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return sec >= 60 ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : `${sec}초`;
};

/** p 가 ms 안에 안 끝나면 실패로 */
function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}
const ROUTE_CHUNK = 6;

type Tab = "list" | "plan" | "result" | "send" | "issues";
type Saving = { vehicles: number; km: number; baseVehicles: number };
type Unassigned = { tripId: string; reason: string; regionId: string; loadKg: number; stopIds: string[] };
type Sheet = {
  /** excel: 엑셀만, history: 이력관리에서 불러옴, merged: 이력관리 + 엑셀 합쳐 보기 */
  source: "excel" | "history" | "merged";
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
  /** 합쳐 보기일 때: 엑셀에서 더한 줄 · 이미 있던 줄 · 내용 다른 것 */
  merge?: { excelName: string; added: number; skipped: number; notOrdered: number; diffs: MergeDiff[] };
};
type Travel = TravelTable & { key: string; live: boolean; failed: number; error?: string; depot: LatLng };
type Geo = {
  done: number;
  total: number;
  /** 먼저 바꾼 주소 수 (지금 배차 날짜 목록에 있는 곳) */
  first: number;
  service: string;
  storable: boolean;
  failed: number;
  apiError: string | null;
};

/** 약속 시간이 있는 노선 (방문 순서를 TMAP 이 바꾸지 않게) */
function hasWindowOf(v: PlannedVehicle, byId: Record<string, Stop>): boolean {
  return v.stops.some((s) => {
    const w = byId[s.stopId]?.timeWindow;
    return !!w && (w.from != null || w.to != null);
  });
}

/**
 * 노선 하나의 경로 요청과 그 열쇠. 열쇠가 같으면(같은 배송지 · 차 크기 · 출발 시각 · 순서 고정 여부) 같은 경로라 다시 받지 않는다.
 * 배차 계획 탭과 [이 계획으로 배차]가 같은 열쇠를 써서, 계획에서 받은 경로를 배차에 그대로 쓴다.
 */
function routeRequestOf(v: PlannedVehicle, byId: Record<string, Stop>, truck: TruckSize | undefined, keepOrder: boolean, startAt: string | undefined, depot: LatLng = DEPOT.coord) {
  const ids = v.stops.map((s) => s.stopId);
  const capacityKg = v.capacityKg ?? (v.type === "5톤" ? 5000 : 4500);
  // 기준 출발지(1번째 출발지)에서 출발 · 복귀로 받는다. 기본 창고가 아니면 열쇠에 넣는다 (예전 열쇠는 그대로)
  const at = depot.lat === DEPOT.coord.lat && depot.lng === DEPOT.coord.lng ? "" : `@${depot.lat},${depot.lng}`;
  const key = [keepOrder ? ids.join(",") : [...ids].sort().join(","), capacityKg, JSON.stringify(truck ?? null), keepOrder ? 1 : 0, (startAt ?? "") + at].join("|");
  return {
    key,
    req: { id: v.id, points: [depot, ...ids.map((id) => byId[id].coord!), depot], stopIds: ids, capacityKg, truck, keepOrder, startAt },
  };
}

/** TMAP 에 물어보는 출발 시각 단위(분). 30분 안쪽 차이는 같은 교통으로 본다 */
const ROUTE_SLOT = 30;
/** 한 노선이 첫 출발 말고 다른 시각대로 받는 경로 수 (배정이 왔다 갔다 해도 끝없이 부르지 않게) */
const ROUTE_SLOTS_MAX = 3;
/** TMAP 경유지 순서 최적화가 받는 최대 곳 수 (_adapters/route/tmap.ts 의 TMAP_OPTIMIZE_MAX 와 같게) */
const ROUTE_OPTIMIZE_MAX = 10;
const slotOf = (m: number) => Math.round(m / ROUTE_SLOT) * ROUTE_SLOT;
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const startAtOf = (date: string, m: number) => (date ? `${date}T${clock(m)}:00+09:00` : undefined);

/** 받은 경로를 이 브라우저 탭에 두는 이름 · 기간 (TMAP 약관: 받은 데이터는 24시간 안에만 쓴다) */
const ROUTE_CACHE_KEY = "delivery-route-cache";
const ROUTE_CACHE_MS = 23 * 60 * 60 * 1000;
const seoulDay = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(ms));
/**
 * 아직 쓸 수 있는 경로: 받은 지 23시간 안.
 * TMAP 사용량이 떨어져 다른 길(승용차 · 직선)로 받은 것은 그날(서울)만 — 다음 날 한도가 다시 차면 바로 화물차 길로 새로 받는다
 */
const usableRoute = (c: CachedRoute) => !!c.at && Date.now() - c.at < ROUTE_CACHE_MS && (!c.quota || seoulDay(c.at) === seoulDay(Date.now()));
const freshRoutes = (routes: Record<string, CachedRoute>) => Object.fromEntries(Object.entries(routes).filter(([, c]) => usableRoute(c)));

/** 받은 도로 거리표 (이 탭에 23시간). sets = 한 번에 받은 곳들(id@좌표), sec·m = "a>b" → 초·m */
const TRAVEL_CACHE_KEY = "delivery-travel-cache";
type TravelCache = { at: number; service: string; sets: string[][]; sec: Record<string, number>; m: Record<string, number> };
function readTravelCache(): TravelCache | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(TRAVEL_CACHE_KEY) ?? "null") as TravelCache | null;
    return c && Date.now() - c.at < ROUTE_CACHE_MS ? c : null;
  } catch {
    return null;
  }
}
function writeTravelCache(tags: string[], service: string, sec: Map<string, number>, m: Map<string, number>) {
  try {
    const old = readTravelCache();
    const c: TravelCache = {
      at: old?.at ?? Date.now(),
      service,
      // 창고 ↔ 곳 거리는 같은 열쇠("depot")로 둔다: 출발지가 바뀌었으면 예전 출발지로 받은 묶음은 버린다
      sets: [...(old?.sets ?? []).filter((set) => set.filter((t) => t.startsWith("depot@")).every((t) => tags.includes(t))), tags].slice(-20),
      sec: { ...(old?.sec ?? {}), ...Object.fromEntries(sec) },
      m: { ...(old?.m ?? {}), ...Object.fromEntries(m) },
    };
    sessionStorage.setItem(TRAVEL_CACHE_KEY, JSON.stringify(c));
  } catch {
    // 저장 공간이 모자라면 그냥 다음에 다시 받는다
  }
}

/** 받아 둔 경로. base = 그 노선의 첫 출발 경로 열쇠, slot = 출발 시각(분) */
type CachedRoute = RouteResponse & { service: string; base?: string; slot?: number; /** 받은 때 (ms) */ at?: number };
type RouteNeed = { key: string; req: ReturnType<typeof routeRequestOf>["req"]; base: string; slot: number };

/**
 * 노선 경로 찾기·요청 만들기 (배차 계획 탭과 [이 계획으로 배차]가 같이 쓴다).
 * 먼저 첫 출발 시각(departMin)으로 받는다 — 약속 시간이 없으면 TMAP 이 방문 순서도 정한다.
 * 다른 시각에 출발하는 노선(2노선부터)은 그 순서 그대로 그 시각대(30분 단위) 교통으로 한 번 더 받는다.
 * 그 시각대 것이 아직 없으면 가장 가까운 시각대 것을 쓰고(exact: false), 받아야 할 요청을 need 로 알려 준다.
 */
function routeKit(
  cache: Record<string, CachedRoute>,
  byId: Record<string, Stop>,
  truckOf: (v: PlannedVehicle) => TruckSize | undefined,
  keepOrderOf: (v: PlannedVehicle) => boolean,
  date: string,
  departMin: number,
  depot: LatLng = DEPOT.coord,
) {
  const first = slotOf(departMin);
  const slotsByBase = new Map<string, CachedRoute[]>();
  for (const c of Object.values(cache)) {
    if (!c.base || c.slot == null || c.slot === first) continue;
    const list = slotsByBase.get(c.base) ?? [];
    list.push(c);
    slotsByBase.set(c.base, list);
  }
  const firstMemo = new WeakMap<PlannedVehicle, ReturnType<typeof routeRequestOf>>();
  const firstReq = (v: PlannedVehicle) => {
    let r = firstMemo.get(v);
    if (!r) firstMemo.set(v, (r = routeRequestOf(v, byId, truckOf(v), keepOrderOf(v), startAtOf(date, departMin), depot)));
    return r;
  };
  // 약속 시간이 없는 노선은 그 시각대에도 TMAP 순서 최적화로 (다중 경유지 30 은 하루 한도가 작다). 순서는 그 시각 것을 쓴다
  const atReq = (v: PlannedVehicle, order: string[] | undefined, slot: number) => {
    const keep = keepOrderOf(v) || v.stops.length > ROUTE_OPTIMIZE_MAX;
    const by = new Map(v.stops.map((x) => [x.stopId, x]));
    const ordered = order?.length === v.stops.length ? order.map((id) => by.get(id)).filter((x): x is PlannedVehicle["stops"][number] => !!x) : v.stops;
    return routeRequestOf({ ...v, stops: ordered.length === v.stops.length ? ordered : v.stops }, byId, truckOf(v), keep, startAtOf(date, slot), depot);
  };
  function find(v: PlannedVehicle, startMin?: number): { route?: CachedRoute & { exact: boolean }; need?: RouteNeed } {
    const f = firstReq(v);
    const base = cache[f.key];
    if (!base) return { need: { ...f, base: f.key, slot: first } };
    const slot = startMin == null ? first : slotOf(startMin);
    if (slot === first) return { route: { ...base, exact: true } };
    // 사용량이 떨어져 다른 길찾기로 받은 운행 · 실패한 운행은 시각대별로 다시 받지 않는다 (교통 예측도 없는 길이라)
    if (base.quota || base.source !== "tmap") return { route: { ...base, exact: true } };
    const others = slotsByBase.get(f.key) ?? [];
    // 가장 가까운 시각대로 받은 TMAP 경로 (없으면 첫 출발 것). 길찾기 실패(직선 추정)는 쓰지 않는다
    let near: CachedRoute = base;
    for (const c of others) if (c.source === "tmap" && Math.abs(c.slot! - slot) < Math.abs((near.slot ?? first) - slot)) near = c;
    const nearRoute = { ...near, order: near.order ?? base.order };
    const hit = others.find((c) => c.slot === slot);
    if (hit) return { route: hit.source === "tmap" ? { ...hit, order: hit.order ?? base.order, exact: true } : { ...nearRoute, exact: true } };
    // 이미 여러 시각대를 받았거나 실패한 적이 있으면(하루 한도 등) 더 부르지 않고 가까운 것으로 끝낸다
    if (others.length >= ROUTE_SLOTS_MAX || others.some((c) => c.source !== "tmap")) return { route: { ...nearRoute, exact: true } };
    const a = atReq(v, base.order, slot);
    return { route: { ...nearRoute, exact: false }, need: { ...a, base: f.key, slot } };
  }
  return { find };
}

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
/** 거리표 열쇠: 곳들 + 등록한 창고 전부 (어느 창고가 기준이 돼도 다시 안 받게 창고를 다 넣어 받는다) */
const whId = (d: { id: string }) => `wh:${d.id}`;
const travelKeyOf = (list: Stop[], depots: { id: string; coord: LatLng }[]) =>
  [...list.map((s) => `${s.id}@${s.coord?.lat},${s.coord?.lng}`), ...depots.map((d) => `${whId(d)}@${d.coord.lat},${d.coord.lng}`)].sort().join("|");

/** YYYY-MM-DD 다음 날 (n 이 -1 이면 전날) */
function nextDay(d: string, n = 1): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/** 엑셀 올리기 ([⋯] 메뉴). 숨기려면 false */
const EXCEL_UPLOAD = true;

const md = (d: string) => (d ? formatDate(d) : "");
type DateStatus = "empty" | "past" | "open" | "partial" | "done";

/** 날짜 목록 진행 상태 표시 */
function statusBadge(t: { status: DateStatus; count: number; locked: number }): { text: string; cls: string } | null {
  if (t.status === "past") return { text: "지난 날짜", cls: badge.blocked };
  if (t.status === "partial") return { text: `확정 ${t.locked}/${t.count}곳`, cls: badge.differ };
  if (t.status === "done") return { text: "확정", cls: badge.ok };
  return null;
}

/** 저장용: 경로 점을 400개까지로 줄인다 (서버로 보내는 크기 제한 1MB) */
function slimPath(v: RoutedVehicle): RoutedVehicle {
  if (!v.path || v.path.length <= 400) return v;
  const step = Math.ceil(v.path.length / 400);
  return { ...v, path: v.path.filter((_, i) => i % step === 0 || i === v.path.length - 1) };
}

const dayLabel = (d: string) => (d ? formatDateWeekday(d) : "날짜 미선택");

// 처음 화면의 두 줄짜리 고르기 단추(이력관리에서 불러오기 · 엑셀 올리기). 아래 작은 설명 줄이 있어 높이를 정하지 않는다.
// 나머지 모양은 팀 공용 버튼 규격(모서리 8px, 흐림 50%)과 같게(UI 통일 2026-12-13).
const PICK_PRIMARY = "inline-flex cursor-pointer flex-col items-center justify-center rounded-lg border px-5 py-3 text-body font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-not-allowed disabled:opacity-50 border-brand-navy bg-brand-navy text-white hover:bg-brand-navy-hover";
const PICK_SECONDARY = "inline-flex cursor-pointer flex-col items-center justify-center rounded-lg border px-5 py-3 text-body font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-not-allowed disabled:opacity-50 border-line bg-white text-ink hover:bg-brand-sky-pale hover:text-brand-navy";

export function DispatchApp({ today, mode, realSend, mailFrom = null, banner }: { today: string; mode: DeliveryMode; realSend: boolean; /** 메일 보내는 계정 (공용 메일 설정 SMTP_USER, 없으면 null) */ mailFrom?: string | null; banner?: ReactNode }) {
  // 맨 먼저: 예전에 이 브라우저에 남긴 배차 기록을 한 번 비운다 (이제 DB 만 쓴다)
  useState(() => {
    resetLocalOnce(mode);
    return 0;
  });
  // 제목 줄 [⋯] 메뉴 열림
  const [moreOpen, setMoreOpen] = useState(false);
  // 제목 줄 날짜 ▾ 메뉴 (다른 날짜 · 달력)
  const [dateMenu, setDateMenu] = useState(false);
  // 날짜 메뉴의 달력 (관리자 모드처럼 확정 · 배송 완료 · 안 끝난 날을 색으로)
  const [dateCal, setDateCal] = useState(false);
  // 제목 줄 날짜 ▾ 메뉴 · [⋯] 메뉴: Esc 로 닫기 (희망 시간 창 · 출고지시서 창과 같게)
  useEffect(() => {
    if (!dateMenu && !moreOpen) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setDateMenu(false);
      setMoreOpen(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [dateMenu, moreOpen]);
  // 배차 날짜와 계획 설정
  // 처음에는 내일로 잡는다. 다른 날짜는 날짜 칸에서 바꾼다.
  // 관리자 모드 [보내기 →]는 ?date=…&send=1 로 열어, 그 날짜 확정 노선으로 배차 결과를 바로 만든다
  const params = useSearchParams();
  const askedDate = params.get("date");
  const [deliveryDate, setDeliveryDate] = useState(() => (askedDate && /^\d{4}-\d{2}-\d{2}$/.test(askedDate) ? askedDate : nextDay(today)));
  const askedSend = useRef(params.get("send") === "1");
  const [departTime, setDepartTime] = useState("08:00");
  const [maxStops, setMaxStops] = useState(DEFAULT_MAX_STOPS);
  // 근교 묶기: 한 노선 안 아파트끼리 서로 최대 거리(km, 도로 거리표가 있으면 도로). 3~15
  const [maxSpanKm, setMaxSpanKm] = useState(DEFAULT_MAX_SPAN_KM);
  const [drivers, setDriversState] = useState<Driver[]>(DEFAULT_DRIVERS);
  /**
   * 그날만 바꾼 차 톤수 (기사 id → kg). 기사님이 그날 다른 차로 올 때. 날짜 작업 settings.tonsOf 에 저장하고
   * 기사 관리의 톤수(drivers, DB)는 그대로 둔다. 배차 계산 · 화면은 dayDrivers 로 본다
   */
  const [tonsOf, setTonsOf] = useState<Record<string, number>>({});
  const dayDrivers = useMemo(() => drivers.map((d) => (tonsOf[d.id] ? { ...d, capacityKg: tonsOf[d.id] } : d)), [drivers, tonsOf]);
  /** 화면(dayDrivers)에서 바뀐 기사 목록을 저장용으로: 톤수는 기사 관리 값 그대로 */
  const baseOf = (list: Driver[]) => list.map((d) => ({ ...d, capacityKg: drivers.find((x) => x.id === d.id)?.capacityKg ?? d.capacityKg }));
  const [tripsPerTruck, setTripsPerTruck] = useState(DEFAULT_TRIPS_PER_TRUCK);
  // 그날만 기사마다 따로 정한 하루 최대 운행 (기사 id → 수). 배차 계획 기사 표 '오늘 최대'. 날짜 작업(settings.tripsOf)에 저장, 다른 날짜로 안 따라감
  const [tripsOf, setTripsOf] = useState<Record<string, number>>({});
  const [reloadMin, setReloadMin] = useState(30);
  // 기사 휴식 (점심 포함, 하루 한 번) restLen분. restFrom~restTo = 평소 점심때(11~14시, 벗어나면 알림). restFrom = null 이면 안 함
  const [restFrom, setRestFrom] = useState<number | null>(11 * 60);
  const [restTo, setRestTo] = useState(14 * 60);
  const [restLen, setRestLen] = useState(60);
  const rest = useMemo<Rest | null>(() => (restFrom == null ? null : { from: restFrom, to: restTo, len: restLen }), [restFrom, restTo, restLen]);
  const [endTime, setEndTime] = useState("18:00");
  // 출발지 여러 곳 (_lib/depots.ts): 창고 목록(배차 계획 → 창고 관리) + 날짜마다 운행 번호별 출발지 · 복귀 장소(지금은 화면에서 안 고름: 모두 퇴근) (날짜 작업 settings)
  const [depotList, setDepotList] = useState<DepotAt[]>([]);
  const [depotIds, setDepotIds] = useState<string[]>([]);
  const [homeId, setHomeId] = useState("");
  // 품목별 출고 창고 (배차 계획 맨 위 표, line-depots.ts). 견적번호 → 품목 키 → 창고 id
  const [lineDepots, setLineDepots] = useState<LineDepots>({});
  // 지난번 창고로 자동으로 채운 줄 · 품목별 지난번 창고 · DB 에서 다 읽었는지 (읽기 전에 채우면 저장된 값을 덮을 수 있어 기다린다)
  const [lineAuto, setLineAuto] = useState<LineAuto>({});
  const [lastDepots, setLastDepots] = useState<LastDepots>({});
  const [lineLoaded, setLineLoaded] = useState(false);

  // 엑셀
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [orderedOnly, setOrderedOnly] = useState(false);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 엑셀 올리기 시작 시각과 지금 (걸린 시간 표시용)
  const [loadStart, setLoadStart] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(0);

  // 날짜별 배차 목록 (견적번호 → 배차 날짜). DB 에만 저장한다.
  const [dates, setDates] = useState<Confirmations>({});
  // 담당자가 직접 정한 약속 시간대 (견적번호 → 시간대). DB 에만 저장한다.
  const [savedWindows, setSavedWindows] = useState<SavedWindows>({});
  // 배차에서 직접 적은 배송지 담당자 (견적번호 → 이름). 엑셀·이력관리 값보다 우선
  const [savedContacts, setSavedContacts] = useState<SavedContacts>({});
  // [주소 확인 필요]에서 고친 주소·무게·하차 방식 (견적번호 → 값). DB 표 quote_delivery_fixes
  const [savedFixes, setSavedFixes] = useState<SavedFixes>({});
  // 관공서로 표시한 곳 (견적번호 → true). DB 표 quote_delivery_gov
  const [savedGov, setSavedGovState] = useState<SavedGov>({});
  // 고치기 전 원래 값 (이력관리·엑셀). 고친 값이 원래와 같으면 저장하지 않으려고
  const origRef = useRef<Map<string, { address: string; weightKg: number; unloadMethod: string }>>(new Map());
  const [tab, setTab] = useState<Tab>("list");
  // 확인 필요 탭: 기본은 배차 목록에 넣은 곳만, 켜면 엑셀 전체
  const [issueAll, setIssueAll] = useState(false);
  // [제외] 뒤 짧은 안내
  const [notice, setNotice] = useState<string | null>(null);

  // 결과
  const [routed, setRoutedRaw] = useState<RoutedVehicle[] | null>(null);
  // 배차 결과는 늘 운행마다 출발지 · 다음 곳을 붙여 둔다 (출발지 설정이 바뀌면 아래 효과가 다시 붙인다)
  const depotOpts = useRef<Parameters<typeof applyDepots>[1]>({ depots: [], coordOf: () => null });
  const setRouted = (list: RoutedVehicle[] | null) => setRoutedRaw(list ? applyDepots(list, depotOpts.current) : list);
  const [routeService, setRouteService] = useState("");
  const [routeProgress, setRouteProgress] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);
  const [saving, setSaving] = useState<Saving | null>(null);
  const [unassigned, setUnassigned] = useState<Unassigned[]>([]);
  // 확정한 노선 (날짜 → 노선). DB 에만 저장한다.
  const [locks, setLocks] = useState<Locks>({});
  // 배송지가 목록에서 빠져 이번 배차에서 확정을 푼 노선 수
  const [lockDropped, setLockDropped] = useState(0);
  // 오늘 기사가 모자라 자동으로 넣은 추가 기사 수 (노선이 남지 않게)
  const [addedDrivers, setAddedDrivers] = useState(0);

  const weekday = weekdayName(deliveryDate);
  const dayLocks = useMemo(() => locks[deliveryDate] ?? [], [locks, deliveryDate]);
  // 갈 곳이 남은 확정 운행 ([빼기]로 다 뺀 운행은 '뺌' 표시로만 남아 있고, 탭 · 확정 목록에서는 없는 운행으로 본다)
  const liveDayLocks = useMemo(() => dayLocks.filter(hasLive), [dayLocks]);
  // 관리자 모드 [빼기]로 대기 목록에 돌아온 곳 (견적번호 → 뺀 날짜). 배송일이 다시 정해지면 표시하지 않는다
  const cutDates = useMemo(() => cancelledDates(locks), [locks]);
  const returnedOf = useCallback(
    (s: Stop) => {
      if (confirmedDateOf(s, dates)) return null;
      for (const k of stopKeys(s)) if (cutDates[k]) return cutDates[k];
      return null;
    },
    [cutDates, dates],
  );

  // DB 저장 (견적번호 기준, _lib/store.ts). 브라우저에는 사본을 두지 않는다 (사본이 DB 를 덮어쓰지 않게).
  // 처음 열 때 DB 를 읽고, 그 뒤로는 바뀐 것만 잠깐 기다렸다가 보낸다. 안 되면 빨간 줄을 띄우고 다시 시도한다.
  const [dbState, setDbState] = useState<"loading" | "ok" | "off">("loading");
  const [dbError, setDbError] = useState<string | null>(null);
  const [dbSaving, setDbSaving] = useState(false);
  const [saveRetry, setSaveRetry] = useState(0);
  const synced = useRef<StoreSnapshot | null>(null);
  const modeRef = useRef(mode);
  const [modeMoved, setModeMoved] = useState<DeliveryMode | null>(null);
  const snapshot = useMemo<StoreSnapshot>(
    () => ({ dates: datesOf(dates), windows: savedWindows, contacts: savedContacts, fixes: savedFixes, gov: savedGov, locks, drivers }),
    [dates, savedWindows, savedContacts, savedFixes, savedGov, locks, drivers],
  );
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // DB 를 못 읽으면 10초마다 다시 읽는다. 그동안 고친 것은 이 화면에만 있고, 읽히면 DB 로 올라간다.
    const fail = (msg: string) => {
      if (!alive) return;
      setDbState("off");
      setDbError(msg);
      timer = setTimeout(load, 10_000);
    };
    const load = () =>
      loadDeliveryStore()
        .then((res) => {
          if (!alive) return;
          if (!res.ok) return fail(res.error);
          if (res.mode !== modeRef.current) {
            setModeMoved(res.mode);
            return;
          }
          const db = res.store;
          setDates((prev) => ({ ...prev, ...toConfirmations(db.dates, prev) }));
          setSavedWindows((prev) => ({ ...prev, ...db.windows }));
          setSavedContacts((prev) => {
            const next = { ...prev, ...(db.contacts ?? {}) };
            setStops((list) => list.map((x) => withContact(x, next)));
            return next;
          });
          setSavedGovState((prev) => {
            const next = { ...prev, ...(db.gov ?? {}) };
            setStops((list) => list.map((x) => withGov(x, next)));
            return next;
          });
          // 고친 주소: 이미 불러온 배송지에도 입히고, 주소가 바뀐 곳은 위치를 다시 찾는다
          setSavedFixes((prev) => ({ ...prev, ...(db.fixes ?? {}) }));
          refixRef.current?.({ ...(db.fixes ?? {}) });
          // 확정 노선은 DB 가 기준
          setLocks(db.locks);
          if (db.drivers.length) setDriversState(db.drivers);
          // DB 를 읽기 전에 이 화면에서 고친 것은 synced 에 없으므로 다음 저장 때 DB 로 올라간다
          synced.current = db;
          setDbError(null);
          setDbState("ok");
        })
        .catch((e) => fail(e instanceof Error ? e.message : String(e)));
    void load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, []);
  // 기사 정보는 운영 관리(새 탭)에서 고친다. 이 탭으로 돌아오면 DB 에서 기사 목록을 다시 읽어 반영한다.
  // 오늘 켜 둔 기사(active)는 이 화면 값을 그대로 둔다.
  useEffect(() => {
    if (dbState !== "ok") return;
    const onFocus = () => {
      loadDeliveryStore()
        .then((res) => {
          if (!res.ok || !res.store.drivers.length) return;
          setDriversState((prev) => {
            const activeOf = new Map(prev.map((d) => [d.id, d.active]));
            const next = res.store.drivers.map((d) => ({ ...d, active: activeOf.get(d.id) ?? d.active }));
            if (synced.current) synced.current = { ...synced.current, drivers: res.store.drivers };
            return next;
          });
          // 확정 노선도 DB 값으로 (관리자 모드에서 [확정 풀기]했을 수 있음)
          setLocks(() => {
            return res.store.locks;
          });
          if (synced.current) synced.current = { ...synced.current, locks: res.store.locks };
        })
        .catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [dbState]);
  // 다른 곳(이력관리 등)에서 납품요청일·희망 시간·배송지 담당자를 바꿨는지 30초마다, 이 탭으로 돌아올 때 확인한다.
  // 값을 통째로 읽어 마지막으로 맞춘 값과 비교한다. 내가 고치고 아직 저장 전이면 건너뛴다(내 수정을 남의 것으로 보지 않게).
  const [outside, setOutside] = useState<{ change: OutsideChange; fresh: StoreSnapshot; count: number } | null>(null);

  // 바뀐 것 중 이미 배차된 건: 가운데 창(popup)으로 알리고, 날짜가 바뀐 곳은 배차 결과에 빨간 표시(flags, stopId → 무엇)를 남긴다.
  // 빨간 표시가 남은 노선은 [기사에게 보내기]를 막는다.
  const [popup, setPopup] = useState<{ rows: (Affected & { done?: string })[]; links: { quoteNo: string; date: string; driver: string; tripId: string; apt: string }[] } | null>(null);
  const [flags, setFlags] = useState<Record<string, string>>({});
  const watchRef = useRef<{ stops: Stop[]; routed: RoutedVehicle[] | null; date: string; locks: Locks }>({ stops: [], routed: null, date: "", locks: {} });
  // 이력관리 → 배차 변경 알림 (quote_delivery_changes_list). 새 알림이 오면 가운데 창을 띄우고,
  // 이미 배차 결과에 있는 곳은 빨간 표시(flags)를 남겨 [기사에게 보내기]를 막는다. [확인]하면 이력관리에 '배차 확인함'.
  const [changes, setChanges] = useState<DeliveryChange[]>([]);
  const [changesOpen, setChangesOpen] = useState(false);
  // 위쪽 [자료 ▾] 펼침
  const [changesBusy, setChangesBusy] = useState(false);
  const seenChanges = useRef<Set<number>>(new Set());
  const snapRef = useRef(snapshot);
  snapRef.current = snapshot;
  const savingRef = useRef(false);
  savingRef.current = dbSaving;
  useEffect(() => {
    if (dbState !== "ok") return;
    let busy = false;
    const check = () => {
      if (busy || document.visibilityState !== "visible") return;
      const pendingMine = () => savingRef.current || !synced.current || !isEmptyChange(diffStore(synced.current, snapRef.current));
      if (pendingMine()) return;
      busy = true;
      loadDeliveryStore()
        .then((res) => {
          if (!res.ok) return;
          // 다른 곳에서 샘플 모드를 켜거나 껐으면: 표가 통째로 바뀐 것이라 '일정이 바뀌었다'가 아니라 새로고침을 안내한다
          if (res.mode !== modeRef.current) {
            setModeMoved(res.mode);
            setOutside(null);
            return;
          }
          if (!synced.current || pendingMine()) return;
          const before = synced.current;
          const change = outsideChanges(before, res.store);
          const count = outsideCount(change);
          if (!count) {
            setOutside(null);
            return;
          }
          const o = { change, fresh: res.store, count };
          // 다른 창·다른 컴퓨터의 배차 화면이 저장한 값: 알림 없이 DB 값으로 조용히 맞춘다.
          // 알림은 이력관리에서 실제로 고친 경우만 띄운다 (아래 이력관리 변경 알림).
          // 이미 배차 결과에 든 곳의 날짜가 달라졌으면 기사에게 잘못 보내지 않게 노선에 빨간 표시만 남긴다.
          const w = watchRef.current;
          const rows = findAffected({ change, before, after: res.store, stops: w.stops, routed: w.routed, routeDate: w.date, locks: w.locks });
          takeOutside(o);
          // 관리자 모드 [빼기]로 대기 목록에 돌아간 곳이 있으면 확정 노선('뺌' 표시)도 DB 값으로 맞춘다
          const cut = cancelledDates(res.store.locks);
          if (change.dates.some((q) => cut[q] && !res.store.dates[q])) {
            setLocks(res.store.locks);
            if (synced.current) synced.current = { ...synced.current, locks: res.store.locks };
          }
          const moved = rows.filter((r) => r.dateMoved && r.inRoute);
          if (moved.length) {
            setFlags((f) => ({ ...f, ...Object.fromEntries(moved.map((r) => [r.stopId, r.what])) }));
            setApproved(false);
          }
        })
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    };
    const timer = setInterval(check, 30_000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
    // takeOutside 는 상태 설정 함수와 받은 값만 쓴다 (매번 새로 만들 필요 없음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbState]);
  // [새로고침]: 바뀐 견적번호만 DB 값으로 바꾼다. 올려 둔 엑셀·배차 결과는 그대로 둔다.
  function takeOutside(o = outside) {
    if (!o) return;
    const { change, fresh } = o;
    const at = new Date().toISOString();
    setDates((prev) => {
      const next = { ...prev };
      for (const k of change.dates) {
        const d = fresh.dates[k];
        if (d) next[k] = prev[k]?.date === d ? prev[k] : { date: d, at };
        else delete next[k];
      }
      return next;
    });
    if (change.windows.length)
      setSavedWindows((prev) => {
        const next = takeFrom(prev, fresh.windows, change.windows);
        setStops((list) => list.map((x) => withWindow(x, next)));
        return next;
      });
    if (change.contacts.length)
      setSavedContacts((prev) => {
        const next = takeFrom(prev, fresh.contacts ?? {}, change.contacts);
        setStops((list) => list.map((x) => withContact(x, next)));
        return next;
      });
    if (synced.current) synced.current = { ...synced.current, dates: fresh.dates, windows: fresh.windows, contacts: fresh.contacts ?? {} };
    setOutside(null);
  }
  useEffect(() => {
    if (dbState !== "ok") return;
    let busy = false;
    const check = () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      loadChanges()
        .then((r) => {
          if (!r.ok) return;
          setChanges(r.list);
          const fresh = r.list.filter((c) => !seenChanges.current.has(c.id));
          if (!fresh.length) return;
          for (const c of fresh) seenChanges.current.add(c.id);
          const w = watchRef.current;
          const marks: Record<string, string> = {};
          for (const c of fresh) {
            const st = w.stops.find((x) => x.orders.some((o) => o.quoteNo === c.quote_no));
            if (st && (w.routed ?? []).some((v) => v.stops.some((x) => x.stopId === st.id))) marks[st.id] = `${c.kind_label} · ${changeText(c)}`;
          }
          if (Object.keys(marks).length) {
            setFlags((f) => ({ ...f, ...marks }));
            setApproved(false);
          }
          setChangesOpen(true);
        })
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    };
    check();
    const timer = setInterval(check, 30_000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [dbState]);
  async function ackChanges(ids: number[]) {
    if (!ids.length) return;
    setChangesBusy(true);
    try {
      const r = await confirmChanges(ids);
      if (!r.ok) return window.alert(r.error);
      const left = changes.filter((c) => !ids.includes(c.id));
      setChanges(left);
      if (!left.length) setChangesOpen(false);
    } finally {
      setChangesBusy(false);
    }
  }
  useEffect(() => {
    if (dbState !== "ok" || !synced.current) return;
    const changes = diffStore(synced.current, snapshot);
    if (isEmptyChange(changes)) return;
    const target = snapshot;
    // 저장이 안 되면 5초 뒤 다시 보낸다 (고친 것은 이 화면에 남아 있다)
    const failSave = (msg: string) => {
      setDbError(msg);
      setSaveRetry((n) => n + 1);
    };
    const t = setTimeout(() => {
      setDbSaving(true);
      saveDeliveryStore(changes, mode)
        .then((r) => {
          if (r.ok) {
            // 확정 노선에 든 곳이라 서버가 안 지운 배송일은 화면에도 다시 넣는다 (DB 와 같게)
            const kept = Object.entries(r.kept ?? {});
            if (kept.length) {
              const at = new Date().toISOString();
              setDates((prev) => ({ ...prev, ...Object.fromEntries(kept.map(([k, d]) => [k, { date: d, at }])) }));
              synced.current = { ...target, dates: { ...target.dates, ...r.kept } };
            } else synced.current = target;
            setDbError(null);
            setSaveRetry(0);
          } else failSave(r.error);
        })
        .catch((e) => failSave(e instanceof Error ? e.message : String(e)))
        .finally(() => setDbSaving(false));
    }, saveRetry ? 5000 : 600);
    return () => clearTimeout(t);
  }, [snapshot, dbState, mode, saveRetry]);
  // 저장 안 된 것이 있으면 창을 닫거나 새로고침할 때 한 번 묻는다
  useEffect(() => {
    if (dbState !== "off" && !dbError) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dbState, dbError]);
  const departMin = toMinutes(departTime);
  const stopById = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, s])), [stops]);
  // 창고 목록 (배차 계획 → 출발지 칸의 창고 관리). 주소로 위치를 찾아 둔다 (좌표는 저장 안 함). 못 찾은 창고는 뺀다
  const [depotsVer, setDepotsVer] = useState(0);
  useEffect(() => {
    let alive = true;
    loadDepots()
      .then(async (r) => {
        if (!r.ok) return;
        const lines = await loadLineDepots().catch(() => null);
        if (alive && lines?.ok) {
          setLineDepots(lines.map);
          setLineAuto(lines.auto);
          setLastDepots(lines.last);
          setLineLoaded(true);
        }
        if (!r.depots.length) return void (alive && setDepotList([]));
        const g = await geocodeAddresses(r.depots.map((d) => d.address)).catch(() => null);
        const at = r.depots.flatMap((d) => {
          const coord = g?.items.find((x) => x.address === d.address)?.coord;
          return coord ? [{ ...d, coord }] : [];
        });
        if (alive) setDepotList(at);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [depotsVer]);

  const useOrdered = orderedOnly && !!sheet?.hasOrderedMarks;
  const inScope = useMemo(() => (useOrdered ? stops.filter((s) => s.orders.some((o) => o.ordered)) : stops), [stops, useOrdered]);
  const issueStops = useMemo(() => inScope.filter((s) => s.issues.length > 0), [inScope]);
  // 위치(좌표)까지 확인된 곳만 대기 목록에 넣는다. 못 찾으면 확인 필요로 간다.
  const readyStops = useMemo(() => inScope.filter((s) => s.issues.length === 0 && s.geocoded && !!s.coord), [inScope]);
  const geocoding = geo !== null && geo.done < geo.total;
  // 엑셀을 읽고 위치 확인이 모두 끝나야 목록과 숫자를 보여 준다 (조금씩 늘어나면 헷갈린다).
  const loading = !!busy || geocoding || (!!sheet && geo === null);
  // 이력관리: 목록을 읽자마자 보여 주고, 위치를 아직 못 찾은 곳은 '불러오는 중…' 표시를 달고 보인다.
  // 엑셀(엑셀만 · 합쳐 보기): 조금씩 늘지 않게 위치를 다 찾은 뒤 한 번에 보여 준다.
  const listLoading = !!busy || (!!sheet && geo === null) || (geocoding && sheet?.source !== "history");
  const pendingOf = (s: Stop) => !s.geocoded && s.issues.length === 0;
  useEffect(() => {
    if (!loading || loadStart == null) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [loading, loadStart]);
  const elapsed = loadStart != null ? elapsedLabel(Math.max(nowMs, loadStart) - loadStart) : "";

  const checks: Record<string, NoteCheck> = useMemo(() => {
    const out: Record<string, NoteCheck> = {};
    for (const s of stops) out[s.id] = checkNotes(s.notes, s.orders.map((o) => o.receivedAt).filter(Boolean).sort()[0] ?? "", deliveryDate);
    return out;
  }, [stops, deliveryDate]);
  const urgency: Record<string, Urgency | null> = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, urgencyOf(s, today)])), [stops, today]);
  const orderDate = useMemo(() => Object.fromEntries(stops.map((s) => [s.id, orderDateOf(s)?.date ?? ""])), [stops]);
  const orderBasis = stops.some((s) => s.orders.some((o) => o.orderedAt)) ? "발주일" : "접수일";

  const dateOf = (s: Stop) => confirmedDateOf(s, dates);
  // 대기 목록: 아직 어느 날짜에도 넣지 않은 곳. 확인 필요인 곳도 표시를 달아 보여 주고,
  // 배차 목록에 넣으면 확인 필요 탭에 모인다 (고치기 전까지는 배차 계획에 들어가지 않는다).
  const waiting = useMemo(
    () => inScope.filter((s) => !confirmedDateOf(s, dates) && (s.issues.length > 0 || !s.geocoded || !!s.coord)),
    [inScope, dates],
  );
  // 이 날 배차 목록에 넣었지만 위치를 아직 찾는 중인 곳 (끝나면 배차 계획에 들어간다)
  const datedPending = useMemo(
    () => (deliveryDate ? inScope.filter((s) => !s.geocoded && s.issues.length === 0 && confirmedDateOf(s, dates) === deliveryDate) : []),
    [inScope, dates, deliveryDate],
  );
  // 고른 날짜의 배차 목록
  const chosen = useMemo(() => (deliveryDate ? readyStops.filter((s) => confirmedDateOf(s, dates) === deliveryDate) : []), [readyStops, dates, deliveryDate]);
  // 창고: 품목마다 고른 창고로 운행마다 들를 창고를 정한다 (depots.ts applyDepots). 기본 창고는 없다
  const depotIdSet = useMemo(() => new Set(depotList.map((d) => d.id)), [depotList]);
  /** 창고를 안 고른 품목이 있는 곳 (다 골라야 배차를 짠다) */
  // 확정한 운행에 든 곳은 잠겨서 못 고르므로 세지 않는다
  const depotMissing = useMemo(() => missingStops(lineDepots, chosen, depotIdSet).filter((s) => !lockOfStop(dayLocks, s)), [lineDepots, chosen, depotIdSet, dayLocks]);
  /**
   * 기준 창고: 그날 가장 많이 싣는 창고. 경로는 이곳 기준으로 받고, 다른 창고는 첫 · 마지막 구간만 바꾼다.
   * 품목 창고를 다 고른 뒤에만 바꾼다 (고르는 도중에 기준이 왔다 갔다 하며 배차 계획을 다시 짜지 않게)
   */
  const mainId = mainDepotId(lineDepots, chosen, depotIdSet);
  const [heldBaseId, setHeldBaseId] = useState(mainId);
  if (depotMissing.length === 0 && heldBaseId !== mainId) setHeldBaseId(mainId);
  const baseDepot = depotAt(heldBaseId, depotList);
  depotOpts.current = { depots: depotList, baseId: baseDepot.id, coordOf: (id) => stopById[id]?.coord, needOf: (id) => (stopById[id] ? stopDepotIds(lineDepots, stopById[id], depotIdSet) : []), loadMin: reloadMin };
  // 품목 창고 · 창고 목록 · 싣는 시간이 바뀌면 배차 결과의 첫 · 마지막 구간을 다시 맞춘다
  const lineSig = useMemo(() => chosen.map((s) => `${s.id}:${stopDepotIds(lineDepots, s, depotIdSet).join(",")}`).join("|"), [chosen, lineDepots, depotIdSet]);
  useEffect(() => {
    setRoutedRaw((r) => (r ? applyDepots(r, depotOpts.current) : r));
  }, [depotList, lineSig, reloadMin, baseDepot.id]);
  const chosenKg = chosen.reduce((sum, s) => sum + s.weightKg, 0);
  // 날짜에 넣었지만 확인 필요로 빠진 곳
  const datedIssueStops = deliveryDate ? issueStops.filter((s) => confirmedDateOf(s, dates) === deliveryDate) : [];
  const urgentWaiting = waiting.filter((s) => urgency[s.id]?.urgent).length;
  // 확인 필요 탭에 보여 줄 곳: 기본은 이 날 배차 목록에 넣은 곳, [전체 보기]면 엑셀 전체 (이 날 것 먼저)
  const issueList = issueAll ? [...datedIssueStops, ...issueStops.filter((s) => !datedIssueStops.includes(s))] : datedIssueStops;

  // [확정 목록] 탭 아래 '다른 날짜' 등: 확정 노선이 있는 날짜별 보냄 · 안 보냄 · 배송 완료 (DB 에서, 아래 효과가 채움)
  const [linkDates, setLinkDates] = useState<{ date: string; sent: number; toSend: number; done: number; ended: boolean }[]>([]);
  // 배차 날짜 목록: 목록이 있는 날짜 + 지금 고른 날짜. 날짜마다 진행 상태를 붙인다.
  // 상태는 저장된 값(아파트별 날짜, 확정 노선)으로만 정한다: 지난 날짜 / 미확정 / 일부 확정 / 확정
  const dateTabs = useMemo(() => {
    const set = new Set<string>(deliveryDate ? [deliveryDate] : []);
    for (const s of [...readyStops, ...issueStops]) {
      const d = confirmedDateOf(s, dates);
      if (d) set.add(d);
    }
    return [...set].sort().map((d) => {
      const list = [...readyStops, ...issueStops].filter((s) => confirmedDateOf(s, dates) === d);
      const locked = list.filter((s) => lockOfStop(locks[d] ?? [], s)).length;
      // 지난 날짜: 다 확정했고 관리자 모드에서 배송 완료(배송 완료 기록에 들어감)면 "done" (날짜 목록에서 빠짐). 아니면 "past"
      const ended = !!linkDates.find((x) => x.date === d)?.ended;
      const status: DateStatus =
        list.length === 0 ? "empty" : d < today ? (locked === list.length && ended ? "done" : "past") : locked === 0 ? "open" : locked < list.length ? "partial" : "done";
      return { date: d, list, count: list.length, locked, status };
    });
  }, [readyStops, issueStops, dates, deliveryDate, locks, today, linkDates]);
  const currentTab = dateTabs.find((d) => d.date === deliveryDate);
  // 다 확정된 날짜는 날짜 목록에서 빼고 [확정 목록]에서 본다 (확정 안 된 곳이 생기면 다시 나온다)
  const otherTabs = dateTabs.filter((d) => d.date !== deliveryDate && d.count > 0 && d.status !== "done");

  // 도로 거리표 (배차 계획을 열 때 TMAP 으로 받는다. 저장하지 않고 이 화면에서만 쓴다)
  const [travel, setTravel] = useState<Travel | null>(null);
  const [travelProgress, setTravelProgress] = useState<string | null>(null);
  const travelBusy = useRef(false);
  const travelReady = !!travel && travel.key === travelKeyOf(chosen, depotList);
  // 표에 없는 쌍은 직선 거리 × 1.35 로 어림한다.
  const roadM = useMemo(
    () =>
      travel?.live
        ? roadMFn(travel, [
            { id: "depot", coord: travel.depot },
            ...depotList.map((d) => ({ id: whId(d), coord: d.coord })),
            ...readyStops.filter((s) => s.coord).map((s) => ({ id: s.id, coord: s.coord! })),
          ])
        : undefined,
    [travel, readyStops, depotList],
  );

  /**
   * 고른 배송지 전체의 도로 거리표를 한 번에 받는다 (권역으로 나누지 않으므로 권역 사이 거리도 필요).
   * TMAP 사용량을 아끼려고 받은 거리표는 이 탭에 23시간 두고(약관: 24시간 안), 이미 받은 곳들만이면 다시 안 부른다
   * (곳을 빼거나 탭을 다시 열거나 새로고침해도). force = [다시 받기]
   */
  async function loadTravel(list: Stop[], force = false) {
    // 창고는 다 같이 받는다 (기준 창고 "depot" + 등록한 창고마다 wh:id). 기준이 바뀌어도 다시 안 받는다
    const depot = DEPOT.coord;
    const key = travelKeyOf(list, depotList);
    if (list.length === 0 || travelBusy.current || (!force && travel?.key === key)) return;
    const pts = [...list.filter((s) => s.coord).map((s) => ({ id: s.id, coord: s.coord! })), ...depotList.map((d) => ({ id: whId(d), coord: d.coord }))];
    const tags = [...pts.map((s) => `${s.id}@${s.coord.lat},${s.coord.lng}`), `depot@${depot.lat},${depot.lng}`];
    const cache = force ? null : readTravelCache();
    if (cache && cache.sets.some((set) => tags.every((t) => set.includes(t)))) {
      setTravel({ key, live: true, sec: new Map(Object.entries(cache.sec)), m: new Map(Object.entries(cache.m)), service: cache.service, failed: 0, depot });
      return;
    }
    travelBusy.current = true;
    const sec = new Map<string, number>();
    const m = new Map<string, number>();
    let failed = 0;
    let error: string | undefined;
    let service = "";
    let live = true;
    try {
      setTravelProgress(`도로 거리 받는 중… ${pts.length}곳`);
      const res = await travelTimes(
        pts.map((s) => ({ id: s.id, lat: s.coord.lat, lng: s.coord.lng })),
        depot,
      );
      service = res.service;
      live = res.live;
      for (const [a, b, t, d] of res.pairs) {
        sec.set(`${a}>${b}`, t);
        if (d > 0) m.set(`${a}>${b}`, d);
      }
      failed = res.failed;
      error = res.error;
      if (live && !error && res.pairs.length) writeTravelCache(tags, service, sec, m);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      setTravel({ key, live, sec, m, service, failed, error, depot });
      setTravelProgress(null);
      travelBusy.current = false;
    }
  }

  function openPlan() {
    setTab("plan");
    void loadTravel(chosen);
  }
  // 배차 계획 탭에서 거리표가 지금 목록 · 창고와 안 맞으면(창고 목록이 늦게 왔거나 곳이 바뀜) 저절로 다시 받는다.
  // 예전에는 [계획 보기] 버튼을 눌러야 계획이 나왔다. 받는 중이면 loadTravel 이 그냥 돌아간다
  useEffect(() => {
    if (tab !== "plan" || !chosen.length || travelReady || travelProgress) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 바깥(TMAP)에서 거리표를 받아 오는 일이라 효과에서 시작한다
    void loadTravel(chosen);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadTravel 은 매번 새로 만들어지는 함수라 넣지 않는다
  }, [tab, chosen, travelReady, travelProgress]);

  // 배차 계획 (배차 계획 탭을 열고 이동 시간표를 받은 뒤 계산)
  // 배차에 쓰는 기사. 확정 운행이 있는 기사는 오늘 나온다 (계획 화면에서 끌 수 없다)
  const planDrivers = useMemo(() => dayDrivers.map((d) => ({ ...d, active: d.active || dayLocks.some((l) => l.truckId === d.id) })), [dayDrivers, dayLocks]);
  // 노선마다 받은 실제 경로 (TMAP 화물차 · 출발 예정 시각 교통 예측). 열쇠가 같으면(배송지 · 순서 · 차 · 날짜 · 출발 시각대) 다시 안 받는다.
  // 서버에는 저장하지 않고 이 브라우저 탭에만 둔다 (새로고침해도 다시 안 부르게). 약관대로 24시간 지나면 버린다
  const [routeCache, setRouteCache] = useState<Record<string, CachedRoute>>({});
  const routeCacheLoaded = useRef(false);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(ROUTE_CACHE_KEY);
      const saved = raw ? freshRoutes(JSON.parse(raw) as Record<string, CachedRoute>) : {};
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 브라우저 저장소는 화면이 뜬 뒤에만 읽을 수 있다
      if (Object.keys(saved).length) setRouteCache((c) => ({ ...saved, ...c }));
    } catch {
      // 못 읽으면 새로 받는다
    }
    routeCacheLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!routeCacheLoaded.current) return;
    // 실패(직선 어림)는 남기지 않는다. 다음에 다시 받아 보게
    const keep = freshRoutes(Object.fromEntries(Object.entries(routeCache).filter(([, c]) => c.source !== "estimate" || c.quota)));
    try {
      if (Object.keys(keep).length) sessionStorage.setItem(ROUTE_CACHE_KEY, JSON.stringify(keep));
    } catch {
      // 저장소가 꽉 차면 이 화면에서만 쓴다
    }
  }, [routeCache]);
  const [routeFailed, setRouteFailed] = useState<Set<string>>(new Set());
  const [routeLoading, setRouteLoading] = useState<string | null>(null);
  // 진행 줄: 이 날짜 기사 링크 (보냈는지 · 보낸 뒤 바뀌었는지)
  const [links, setLinks] = useState<LinkLite[]>([]);
  // 확정한 운행이 있는 날 [+ 넣기]: 새 운행으로 따로 넣을지, 확정을 풀고 다시 짤지 묻는 창
  const [addAsk, setAddAsk] = useState<Stop[] | null>(null);
  const [sending, setSending] = useState(false);
  // [확정 목록] 탭: 링크 복사용 (문자 머리 회사 이름 · 오늘)
  const [office, setOffice] = useState<{ links: OfficeLinkView[]; company: string; today: string } | null>(null);
  /**
   * 확정한 운행의 고정 출발 시각: 확정할 때 정한 값. 없으면(이 기능 전에 확정) 보낸 링크의 출발 시각, 그것도 없으면 계산.
   * 뒤에서 무엇을 고쳐도 기사님이 받은 출발 시각이 안 바뀐다.
   */
  const pinFrom = (list: LockedTrip[], truckId?: string, tripNo?: number): number | undefined => {
    if (!truckId || tripNo == null) return undefined;
    const l = list.find((x) => x.truckId === truckId && x.tripNo === tripNo);
    if (!l) return undefined;
    if (l.startMin != null) return l.startMin;
    const link = office?.links.find((k) => k.truckId === truckId && k.tripId.endsWith(` · ${tripNo}노선`));
    return link ? minOfDay(link.plannedStart) : undefined;
  };
  // 배차 계획: 확정 운행은 다시 짜지 않고 그대로 (그 기사는 확정 운행 뒤부터 새 운행). 남은 곳만 새로 짠다
  const planLocks = useMemo(() => {
    const r = resolveLocks(dayLocks, chosen);
    return { trips: r.trips, free: r.trips.length ? remainingStops(chosen, r.trips) : chosen };
  }, [dayLocks, chosen]);
  const planKit = useMemo(() => {
    const byId = Object.fromEntries(chosen.map((s) => [s.id, s]));
    const active = planDrivers.filter((d) => d.active);
    // 확정 운행은 [이 계획으로 배차]와 같게: 그 기사 차 크기 · 순서 그대로 (같은 열쇠라 받은 길을 같이 쓴다)
    const isLock = (v: PlannedVehicle) => v.id.startsWith("lock:");
    return routeKit(
      freshRoutes(routeCache),
      byId,
      (v) => (isLock(v) ? truckSizeOf(drivers.find((d) => d.id === v.truckId)) : largestTruckFor(active, v.capacityKg ?? (v.type === "5톤" ? 5000 : 4500))),
      (v) => isLock(v) || hasWindowOf(v, byId),
      deliveryDate,
      departMin,
      baseDepot.coord,
    );
  }, [routeCache, chosen, planDrivers, drivers, deliveryDate, departMin, baseDepot.coord]);
  const plan = useMemo(
    () =>
      tab === "plan" && chosen.length > 0 && travelReady
        ? buildPlan({
            stops: planLocks.free,
            allStops: chosen,
            locked: { trips: planLocks.trips, pinOf: (truckId, tripNo) => pinFrom(dayLocks, truckId, tripNo) },
            drivers: planDrivers,
            rules: { tripsPerTruck, tripsOf, reloadMin, endMin: toMinutes(endTime), rest },
            maxStops,
            maxSpanKm,
            departMin,
            isUrgent: (id) => !!urgency[id]?.urgent,
            roadM,
            depot: baseDepot.coord,
            realRoute: (v, start) => {
              const r = planKit.find(v, start).route;
              return r ? { legs: r.legs, order: r.order, exact: r.exact } : undefined;
            },
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pinFrom 은 dayLocks · office 로만 바뀐다
    [tab, chosen, planLocks, dayLocks, office, planDrivers, tripsPerTruck, tripsOf, reloadMin, rest, endTime, maxStops, maxSpanKm, departMin, urgency, travelReady, roadM, planKit, baseDepot.coord],
  );
  // 계획 노선 중 아직 실제 경로가 없는 것 → 잠깐 멈춘 뒤(설정을 연달아 바꾸는 동안 안 부르게) 한 번에 받는다
  const missingRoutes = useMemo(() => {
    if (!plan) return [];
    // 첫 출발 경로가 먼저, 2노선부터의 출발 시각대 경로는 그다음 (첫 출발 경로의 순서를 써야 해서)
    const seen = new Set<string>();
    const first = plan.routeTrips.map((v) => planKit.find(v).need);
    const later = first.some(Boolean) ? [] : plan.tripStarts.map((x) => planKit.find(x.v, x.start).need);
    return [...first, ...later].filter((x): x is RouteNeed => !!x && !routeFailed.has(x.key) && !seen.has(x.key) && !!seen.add(x.key));
  }, [plan, planKit, routeFailed]);
  const missingSig = missingRoutes.map((x) => x.key).join("\n");
  useEffect(() => {
    if (!missingRoutes.length) return;
    let alive = true;
    const timer = setTimeout(async () => {
      const got: Record<string, CachedRoute> = {};
      const failed: string[] = [];
      const later = missingRoutes.some((x) => x.slot !== slotOf(departMin));
      let done = 0;
      for (const part of chunk(missingRoutes, ROUTE_CHUNK)) {
        if (!alive) return;
        setRouteLoading(`${later ? "2번째 운행부터 출발 시각 교통 받는 중" : "실제 길 시간 받는 중"}… 운행 ${done}/${missingRoutes.length}`);
        try {
          const res = await routeVehicles(part.map((x) => ({ ...x.req, id: x.key })));
          const meta = new Map(part.map((x) => [x.key, x]));
          for (const r of res.routes) got[r.id] = { ...r, service: res.service, base: meta.get(r.id)?.base, slot: meta.get(r.id)?.slot, at: Date.now() };
        } catch {
          failed.push(...part.map((x) => x.key));
        }
        done += part.length;
      }
      if (!alive) return;
      setRouteCache((c) => ({ ...c, ...got }));
      if (failed.length) setRouteFailed((f) => new Set([...f, ...failed]));
      setRouteLoading(null);
    }, 700);
    return () => {
      alive = false;
      clearTimeout(timer);
      setRouteLoading(null);
    };
    // 빠진 노선 목록(열쇠)이 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingSig]);

  function resetResult() {
    setNotice(null);
    setRouted(null);
    // 확정 운행이 있는 날짜면 아래 자동 효과가 확정 운행으로 배차 결과를 다시 만든다 (확정 목록이 비지 않게)
    autoResult.current = "";
    setSaving(null);
    setUnassigned([]);
    setApproved(false);
    setFocusId(null);
  }

  function setDrivers(next: Driver[]) {
    setDriversState(next);
    resetResult();
  }

  // 오늘 나오는 기사는 담당자가 먼저 고른다 (배차 계획 ① 기사님 고르기). 시스템이 저절로 켜거나 끄지 않는다.
  // 고른 기사는 날짜 작업(settings.driverIds)에 저장. 새 날짜는 지난번 고른 기사님으로 미리 체크해 두고(용달은 빼고) 확인을 받는다.
  const [driversPicked, setDriversPicked] = useState(false);
  /** 새 날짜에서 지난번 고른 기사님으로 미리 체크했는지 (① 위에 안내 한 줄) */
  const [pickedFromLast, setPickedFromLast] = useState(false);
  /** [기사님·톤수 다시 고르기] 중 (고른 값은 저장된 그대로 두고 고르기 화면만 다시 보인다) */
  const [repicking, setRepicking] = useState(false);
  /** 날짜를 열 때 오늘 나오는 기사 넣기. picked = 그 날짜에 이미 고른 값 (아니면 지난번 값으로 미리 체크만) */
  function loadPick(ids: string[] | undefined, picked: boolean, tons?: Record<string, number>) {
    setTonsOf(picked ? (tons ?? {}) : {});
    setDriversState((prev) =>
      prev.map((d) => ({ ...d, active: ids ? ids.includes(d.id) && (picked || d.employment !== "contract") : d.active && d.employment !== "contract" })),
    );
    setDriversPicked(picked && !!ids);
    setPickedFromLast(!picked && !!ids);
    setRepicking(false);
  }
  /** 저장용: 고른 기사 id (안 골랐으면 "") */
  const pickedKey = driversPicked ? drivers.filter((d) => d.active).map((d) => d.id).join(",") : "";
  /** [이 기사님들로 배차 짜기]: 나오는 기사 + 그날 톤수 (기사 관리 값과 같으면 안 적음) */
  function confirmPick(next: Driver[], tons: Record<string, number>) {
    const diff = Object.fromEntries(Object.entries(tons).filter(([id, kg]) => drivers.find((d) => d.id === id)?.capacityKg !== kg));
    // 용달은 고르기 화면에 없다: 처음 고를 때는 끄고(확정 운행이 있으면 켬), 다시 고르기면 켜 둔 그대로
    next = next.map((d) => (d.employment === "contract" ? { ...d, active: d.active || (repicking && !!drivers.find((x) => x.id === d.id)?.active) } : d));
    setDriversPicked(true);
    setPickedFromLast(false);
    setRepicking(false);
    setTonsOf(diff);
    setDrivers(baseOf(next));
  }

  /** [추천 인원에 맞추기]: 다시 자동으로 맞추는 상태로 돌린다 */
  /** [n명으로도 됨 · 맞추기]: 줄여도 다 도는 수(plan.fewer)로 줄인다. 담당자가 고른 것으로 보고 그날은 자동으로 다시 늘리지 않는다 */
  function autoFitDrivers() {
    if (!plan || plan.fewer == null) return;
    editDrivers(fitDrivers(drivers, plan.fewer));
  }

  /** 화면에서 담당자가 기사를 바꿀 때. 휴대폰·이름만 바꾸면 배차에 영향이 없으므로 결과와 자동 맞춤을 그대로 둔다 */
  function editDrivers(next: Driver[]) {
    const key = (list: Driver[]) => JSON.stringify(list.map((d) => [d.id, d.active, d.capacityKg, d.employment]));
    if (key(next) === key(drivers)) {
      setDriversState(next);
      return;
    }
    setDrivers(next);
  }

  /**
   * 배차 날짜에 넣기 / 빼기 (date = null 이면 대기 목록으로).
   * 다른 날짜의 확정 노선에 든 곳이면 먼저 묻고, 그 노선(과 같은 기사의 뒤 노선) 확정을 같이 푼다.
   * (배송일만 빠지고 확정 노선이 남으면 '확정한 노선에 들어 있던 곳이 없다'가 뜬다.) 취소하면 false.
   */
  function setDateFor(list: Stop[], date: string | null): boolean {
    const hit: { date: string; lock: LockedTrip }[] = [];
    for (const [d, ls] of Object.entries(locks)) {
      if (d === date) continue;
      for (const s of list) {
        const l = lockOfStop(ls, s);
        if (l && !hit.some((h) => h.date === d && h.lock.truckId === l.truckId && h.lock.tripNo === l.tripNo)) hit.push({ date: d, lock: l });
      }
    }
    if (hit.length) {
      const names = hit.map((h) => `${md(h.date)} ${h.lock.driverName} ${h.lock.tripNo}번째 운행`).join(", ");
      if (!window.confirm(`확정한 운행에 든 곳이 있습니다 (${names}).

옮기면 이 운행과 같은 기사의 뒤 운행 확정이 풀립니다. 그래도 옮길까요?`)) return false;
      setLocks((prev) => {
        const next = { ...prev };
        for (const h of hit) {
          const ls = unlockTrip(next[h.date] ?? [], h.lock.truckId, h.lock.tripNo);
          if (ls.length) next[h.date] = ls;
          else delete next[h.date];
        }
        return next;
      });
    }
    // 지금 보는 날짜의 배차 결과는 이 날짜 목록이 바뀔 때만 버린다.
    // (다른 날짜를 ✕로 비울 때 보던 날짜 결과까지 지워져 화면이 번쩍이고, 확정 노선 결과가 다시 안 만들어지던 문제)
    const touchesToday = date === deliveryDate || list.some((s) => confirmedDateOf(s, dates) === deliveryDate) || hit.some((h) => h.date === deliveryDate);
    setDates((prev) => withStopDate(prev, list, date));
    if (touchesToday) resetResult();
    return true;
  }

  // 줄의 날짜 칸으로 다른 날짜에 보내면 그 줄이 목록에서 사라진다. 잘못 만진 줄 알지 않게
  // 아래에 5초 안내([되돌리기])를 띄우고, 위쪽 다른 날짜 목록의 그 날짜를 잠깐 반짝인다.
  const [moved, setMoved] = useState<{ stop: Stop; to: string; from: string | null } | null>(null);
  const [flashDate, setFlashDate] = useState<string | null>(null);
  const movedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function moveStopDate(s: Stop, d: string | null) {
    const from = confirmedDateOf(s, dates);
    if (!setDateFor([s], d)) return;
    if (!d || d === deliveryDate) return;
    setMoved({ stop: s, to: d, from });
    setFlashDate(d);
    if (movedTimer.current) clearTimeout(movedTimer.current);
    movedTimer.current = setTimeout(() => {
      setMoved(null);
      setFlashDate(null);
    }, 5000);
  }

  // 배차 날짜를 먼저 고르고 엑셀을 올린다: 읽기 → 아파트별로 묶기 → 그 날짜로 확정된 곳은 바로 배차 목록 → 주소를 좌표로
  // 엑셀을 올리면 이력관리를 불러온 상태에서는 [합치기] / [엑셀만 보기]를 묻는다
  const [excelAsk, setExcelAsk] = useState<File | null>(null);
  const [diffOpen, setDiffOpen] = useState(false);
  const historyBase = useRef<ParsedSheet | null>(null);
  // 올린 엑셀은 계정별로 1개 DB 에 기억한다 (_lib/excel-db.ts, 읽어 낸 내용만). 새로고침·다른 컴퓨터에서도 다시 올리지 않는다.
  // [엑셀 지우기]를 누르거나 새 엑셀을 올릴 때 바뀐다. 30일 동안 안 쓰면 지운다. 다른 계정에는 안 보인다.
  // 올린 뒤에는 위쪽 [이력관리 | 엑셀 | 합쳐 보기]로 다시 올리지 않고 바꿔 본다.
  /** savedAt: DB 에 올라간 시각 (저장 못 했으면 null: 이 화면에서만 씀) */
  const [excelFile, setExcelFile] = useState<{ sheet: ParsedSheet; name: string; savedAt: number | null } | null>(null);
  // 처음 열 때 내 엑셀을 읽는다 (DB 저장값과 같이). 읽은 뒤에 이력관리를 불러오고, 마지막에 보던 보기(엑셀 · 합쳐 보기)로 연다
  const [cacheReady, setCacheReady] = useState(false);
  const restoreView = useRef<ExcelView | null>(null);
  // 엑셀로 확정한 곳의 엑셀 줄 (_lib/lock-rows.ts): 이력관리로 볼 때 확정 운행의 곳을 채운다. 내 엑셀과 같이 처음에 읽는다
  const lockRows = useRef<LockRows>({});
  useEffect(() => {
    let alive = true;
    loadLockRows()
      .then((r) => {
        if (alive && r.ok) lockRows.current = { ...r.rows, ...lockRows.current };
      })
      .catch(() => {})
      .then(() => loadMyExcel())
      .then((r) => {
        if (!alive) return;
        // 엑셀 올리기를 숨겼으므로 예전에 올린 엑셀은 쓰지 않는다 (샘플은 샘플 모드로)
        if (r.ok && r.excel && EXCEL_UPLOAD) {
          setExcelFile({ sheet: r.excel.sheet, name: r.excel.name, savedAt: r.excel.savedAt });
          restoreView.current = r.excel.view;
        }
      })
      .catch(() => {})
      .finally(() => alive && setCacheReady(true));
    return () => {
      alive = false;
    };
  }, []);
  // 다른 컴퓨터에서 엑셀을 바꾸거나 지웠는지: 이 탭으로 돌아올 때 확인한다 (null = 지움, 숫자 = 새로 올린 시각)
  const [excelElsewhere, setExcelElsewhere] = useState<number | null | undefined>(undefined);
  const excelStamp = useRef<number | null | undefined>(undefined);
  excelStamp.current = excelFile ? excelFile.savedAt ?? undefined : null;
  useEffect(() => {
    const check = () => {
      // 엑셀 올리기를 숨긴 동안은 확인하지 않는다 (예전에 저장된 엑셀·샘플이 남아 있어도 안 씀)
      if (!EXCEL_UPLOAD || document.visibilityState !== "visible" || excelStamp.current === undefined) return;
      void checkMyExcel().then((stamp) => {
        if (stamp === undefined || stamp === excelStamp.current) return setExcelElsewhere(undefined);
        setExcelElsewhere(stamp);
      });
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  /** [바꾸기]: 다른 컴퓨터에서 바꾼 엑셀로 (지웠으면 이력관리만) */
  async function takeExcelElsewhere() {
    setExcelElsewhere(undefined);
    const r = await loadMyExcel().catch(() => null);
    if (!r?.ok) return setError(r ? r.error : "엑셀을 읽지 못했습니다");
    const view = sheet?.source;
    if (!r.excel) {
      setExcelFile(null);
      if (view && view !== "history") await showView("history");
      return;
    }
    const excel = { sheet: r.excel.sheet, name: r.excel.name, savedAt: r.excel.savedAt };
    setExcelFile(excel);
    if (view === "excel") await applyParsed(excel.sheet, { source: "excel", fileName: excel.name });
    else if (view === "merged" && historyBase.current) await applyMerged(historyBase.current, excel);
  }
  async function forgetExcel() {
    const what = `올린 엑셀(${excelFile?.name})`;
    if (!excelFile || !window.confirm(`${what}을 뺄까요? 다른 컴퓨터에서도 빠지고 이력관리 내용만 남습니다.`)) return;
    const r = await clearMyExcel().catch(() => ({ ok: false as const, error: "지우지 못했습니다" }));
    if (!r.ok) return setError(`엑셀을 지우지 못했습니다: ${r.error}`);
    setExcelFile(null);
    setExcelElsewhere(undefined);
    restoreView.current = null;
    if (sheet && sheet.source !== "history") await showView("history");
  }
  function onUpload(file: File) {
    if (historyBase.current && sheet && sheet.source !== "excel") setExcelAsk(file);
    else void uploadExcel(file, false);
  }

  async function uploadExcel(file: File, merge: boolean) {
    setExcelAsk(null);
    if (!deliveryDate) {
      setError("먼저 배차 날짜를 고르세요.");
      return;
    }
    setError(null);
    setBusy("엑셀 읽는 중…");
    const start = Date.now();
    setLoadStart(start);
    setNowMs(start);
    resetResult();
    setTab("list");
    try {
      await readUpload(file, merge);
    } catch (e) {
      setError(`엑셀을 처리하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(null);
      // 위치 찾기 중에 멈췄으면 남은 곳은 확인 필요로 넘기고 화면을 푼다
      setGeo((g) => (g ? { ...g, done: g.total } : { done: 0, total: 0, first: 0, service: "", storable: false, failed: 0, apiError: null }));
    }
  }

  async function readUpload(file: File, merge: boolean) {
    const fd = new FormData();
    fd.set("file", file);
    fd.set("view", merge && historyBase.current ? "merged" : "excel");
    const res = await withTimeout(parseUpload(fd), 60_000, "엑셀 읽기가 1분 넘게 걸려 멈췄습니다. 다시 올려 주세요.");
    if ("error" in res) {
      setError(res.error);
      setBusy(null);
      return;
    }
    const { savedAt, saveError, ...parsed } = res;
    const excel = { sheet: parsed, name: file.name, savedAt };
    setExcelFile(excel);
    setExcelElsewhere(undefined);
    if (saveError) setError(`엑셀을 저장하지 못해 이 화면에서만 씁니다 (새로고침하면 다시 올려야 함): ${saveError}`);
    const base = historyBase.current;
    if (merge && base) {
      await applyMerged(base, excel);
      return;
    }
    await applyParsed(parsed, { source: "excel", fileName: file.name });
  }

  /** 보기 바꾸기: 다시 읽지 않고 기억해 둔 이력관리·엑셀로 (위치만 다시 찾는다) */
  async function showView(view: Sheet["source"]) {
    const base = historyBase.current;
    if (view === "history" && !base) return void onHistory();
    if (view !== "history" && !excelFile) return;
    if (view === "merged" && !base) return;
    setError(null);
    const start = Date.now();
    setLoadStart(start);
    setNowMs(start);
    resetResult();
    setTab("list");
    if (view !== "history" && excelFile!.savedAt != null) void saveMyExcelView(view);
    if (view === "history") await applyParsed(base!, { source: "history", fileName: "이력관리" });
    else if (view === "excel") await applyParsed(excelFile!.sheet, { source: "excel", fileName: excelFile!.name });
    else await applyMerged(base!, excelFile!);
  }

  async function applyMerged(base: ParsedSheet, excel: { sheet: ParsedSheet; name: string }) {
    const m = mergeSheets(base, excel.sheet);
    await applyParsed(m.sheet, { source: "merged", fileName: excel.name }, { excelName: excel.name, added: m.added, skipped: m.skipped, notOrdered: m.notOrdered, diffs: m.diffs });
  }

  /** [이력관리에서 불러오기]: 접수 DB 의 발주된 건을 엑셀처럼 (읽기만) */
  async function onHistory() {
    if (!deliveryDate) {
      setError("먼저 배차 날짜를 고르세요.");
      return;
    }
    setError(null);
    setBusy("이력관리 읽는 중…");
    const start = Date.now();
    setLoadStart(start);
    setNowMs(start);
    resetResult();
    setTab("list");
    try {
      const res = await withTimeout(loadHistory(), 60_000, "이력관리 읽기가 1분 넘게 걸려 멈췄습니다. 다시 눌러 주세요.");
      if ("error" in res) {
        setError(res.error);
        setBusy(null);
        return;
      }
      historyBase.current = res;
      // 합쳐 보던 중이면 새 이력관리에 기억해 둔 엑셀을 다시 합친다 (새로고침 뒤 처음 열 때는 마지막에 보던 보기로)
      const restore = restoreView.current;
      restoreView.current = null;
      if (excelFile && (restore === "merged" || (!restore && sheet?.source === "merged"))) await applyMerged(res, excelFile);
      else if (excelFile && restore === "excel") await applyParsed(excelFile.sheet, { source: "excel", fileName: excelFile.name });
      else await applyParsed(res, { source: "history", fileName: `이력관리 · 발주된 건 ${res.receipts}건` });
    } catch (e) {
      setError(`이력관리를 불러오지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(null);
      setGeo((g) => (g ? { ...g, done: g.total } : { done: 0, total: 0, first: 0, service: "", storable: false, failed: 0, apiError: null }));
    }
  }

  // 들어오면 이력관리에서 자동으로 불러온다 (DB 에 저장한 날짜·시간을 먼저 읽은 뒤)
  // 목록이 비어 있으면 언제든(새 날짜 · 새로고침 · 하루가 넘어간 뒤) 이력관리를 기본으로 불러온다.
  // 실패해도 한 번 더 시도하고, 두 번 다 실패하면 아래 [이력관리에서 불러오기] · [엑셀 올리기] 화면이 남는다
  const autoTries = useRef(0);
  useEffect(() => {
    if (sheet) {
      autoTries.current = 0;
      return;
    }
    if (autoTries.current >= 2 || !cacheReady || dbState === "loading" || busy || !deliveryDate) return;
    autoTries.current += 1;
    void onHistory();
  });

  const autoResult = useRef("");
  // 확정 노선 중 지금 이 날짜 목록에 없는 곳: 기사 · 노선 · 아파트 · 이유 (있으면 배차 결과를 자동으로 만들지 않는다)
  const lockMissing = useMemo(() => {
    if (!sheet || loading || !dayLocks.length) return [];
    const keys = new Set(chosen.flatMap((x) => stopKeys(x)));
    const lines: string[] = [];
    for (const l of dayLocks)
      for (const x of liveStops(l)) {
        if (x.keys.some((k) => keys.has(k))) continue;
        const s = stops.find((st) => stopKeys(st).some((k) => x.keys.includes(k)));
        const other = s ? confirmedDateOf(s, dates) : null;
        const why = !s ? "목록에 없음 (이력관리에서 발주 체크가 빠졌거나, 엑셀 줄을 남기기 전에 엑셀로 확정한 곳)" : other && other !== deliveryDate ? `배송일이 ${md(other)}로 바뀜` : "배송일이 빠짐 (대기 목록에 있음)";
        lines.push(`${l.driverName} ${l.tripNo}번째 운행 · ${s?.apartment ?? (x.keys.filter((k) => !k.startsWith("row-")).join(", ") || "이름 모름")} — ${why}`);
      }
    return lines;
  }, [sheet, loading, dayLocks, chosen, stops, dates, deliveryDate]);
  // 엑셀(엑셀만 · 합쳐 보기)에서 가져와 확정한 곳은 그 엑셀 줄을 DB 에 남긴다 → 이력관리로 봐도 확정 운행이 그대로 (_lib/lock-rows.ts)
  useEffect(() => {
    if (dbState !== "ok" || !sheet || sheet.source === "history") return;
    const rows = excelRowsToSave(
      stops.flatMap((s) => s.orders),
      sheet.source,
      lockedQuoteNos(locks),
      lockRows.current,
    );
    if (!Object.keys(rows).length) return;
    const t = setTimeout(() => {
      saveLockRows(rows, mode)
        .then((r) => {
          if (r.ok) lockRows.current = { ...lockRows.current, ...rows };
        })
        .catch(() => {});
    }, 1000);
    return () => clearTimeout(t);
  }, [dbState, sheet, stops, locks, mode]);
  // ── 날짜별 하던 작업 자동 저장 (quote_delivery_drafts) ──
  // 날짜를 열면 그 날짜 작업(보던 탭 · 계획 설정 · 확정 전 배차 결과)을 불러오고, 바꿀 때마다 1초 뒤 저장한다.
  // 저장한 뒤 배차 목록이 바뀌었으면 결과는 버리고 '다시 짜야 함'을 알린다. 배송일 7일 지난 작업은 서버가 지운다.
  const [draftList, setDraftList] = useState<DraftInfo[]>([]);
  const [draftFor, setDraftFor] = useState("");
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [draftWho, setDraftWho] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadDraftList(today)
      .then((r) => alive && r.ok && setDraftList(r.list))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [today]);
  const whoText = (at: number, by: string | null) => `${by ? `${by.split("@")[0]} · ` : ""}${formatDateTime(at)} 저장`;
  /** 배차 계획 설정 넣기. orDefault 면 빠진 값은 기본값으로 */
  function applySettings(st: DraftSettings, orDefault = false) {
    if (st.departTime || orDefault) setDepartTime(st.departTime || "08:00");
    if (st.maxStops != null || orDefault) setMaxStops(st.maxStops ?? DEFAULT_MAX_STOPS);
    // 예전 저장값 '제한 없음(0)'·20·30km 는 권역으로 나눌 때 값이라 3~15km 로 맞춘다
    if (st.maxSpanKm != null || orDefault) setMaxSpanKm(!st.maxSpanKm ? DEFAULT_MAX_SPAN_KM : Math.min(MAX_SPAN_KM, Math.max(MIN_SPAN_KM, st.maxSpanKm)));
    if (st.tripsPerTruck != null || orDefault) setTripsPerTruck(st.tripsPerTruck ?? DEFAULT_TRIPS_PER_TRUCK);
    if (st.reloadMin != null || orDefault) setReloadMin(st.reloadMin ?? 30);
    if (st.restFrom !== undefined || orDefault) setRestFrom(st.restFrom === undefined ? 11 * 60 : st.restFrom);
    if (st.restTo != null || orDefault) setRestTo(st.restTo ?? 14 * 60);
    if (st.restLen != null || orDefault) setRestLen(st.restLen ?? 60);
    if (st.endTime || orDefault) setEndTime(st.endTime || "18:00");
    if (st.tripsOf !== undefined || orDefault) setTripsOf(st.tripsOf ?? {});
    if (st.depotIds !== undefined || orDefault) setDepotIds(st.depotIds ?? []);
    if (st.homeId !== undefined || orDefault) setHomeId(st.homeId ?? "");
  }
  function applyDraft(d: Draft) {
    applySettings({ ...d.settings, tripsOf: d.settings.tripsOf ?? {} });
    loadPick(d.settings.driverIds, true, d.settings.tonsOf);
    setDraftWho(whoText(d.updatedAt, d.updatedBy));
    let restored = false;
    if (d.result) {
      const now = chosen.map((x) => x.id).sort().join("|");
      if (d.result.stopIds.join("|") === now) {
        setRouted(d.result.routed);
        setRouteService(d.result.routeService);
        setSaving(d.result.saving);
        setUnassigned(d.result.unassigned);
        setApproved(d.result.approved);
        autoResult.current = d.date;
        restored = true;
      } else {
        setDraftNote("저장한 뒤 배차 목록이 바뀌어, 확정 안 한 운행은 다시 짜야 합니다. 배차 계획에서 [이 계획으로 배차]를 누르세요.");
      }
    }
    const tabs: Tab[] = ["list", "issues", "plan", "result", "send"];
    const want = tabs.includes(d.tab as Tab) ? (d.tab as Tab) : "list";
    if (askedSend.current) setTab("send");
    else if ((want === "result" || want === "send") && !restored && !liveDayLocks.length) setTab("plan");
    else setTab(want);
  }
  useEffect(() => {
    if (!deliveryDate || draftFor === deliveryDate || !sheet || loading || dbState === "loading") return;
    const date = deliveryDate;
    let alive = true;
    loadDraft(date)
      .then((r) => {
        if (!alive) return;
        setDraftNote(null);
        setDraftWho(null);
        if (r.ok && r.draft) applyDraft(r.draft);
        // 작업이 없는 새 날짜: 마지막으로 쓴 설정으로 시작 (없으면 기본값). 보던 날짜 값이 따라오지 않게 늘 정해 준다
        else if (r.ok) {
          applySettings({ ...(r.lastSettings ?? {}), tripsOf: undefined }, true);
          loadPick(r.lastSettings?.driverIds, false);
          // 하던 작업 기록이 없으면 그 날짜가 어디까지 했는지로 탭을 고른다 (날짜 목록의 단계 글자와 같게):
          // 링크 보냄 → 확정 목록, 확정만 → 배차 결과(아래 효과가 확정 노선으로 결과를 만든다), 나머지 → 납품 일정
          const ln = linkDates.find((x) => x.date === date);
          if (askedSend.current) setTab("send");
          else if (ln && ln.sent + ln.toSend > 0) {
            askedSend.current = true;
            setTab("send");
          } else if ((locks[date] ?? []).some(hasLive)) setTab("result");
          else setTab("list");
        }
        setDraftFor(date);
      })
      .catch(() => alive && setDraftFor(date));
    return () => {
      alive = false;
    };
    // applyDraft 는 그때의 목록(chosen)으로 비교한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryDate, draftFor, sheet, loading, dbState]);
  // 저장: 바뀐 뒤 1초. 날짜를 바꾸면 남은 저장을 바로 보낸다
  const pendingDraft = useRef<{ date: string; tab: string; settings: DraftSettings; result: DraftResult | null } | null>(null);
  const flushDraft = () => {
    const p = pendingDraft.current;
    pendingDraft.current = null;
    if (!p) return;
    void saveDraft(p.date, p.tab, p.settings, p.result, mode).then((r) => {
      if (!r.ok) return setDraftNote(`하던 작업을 저장하지 못했습니다: ${r.error}`);
      setDraftList((list) => [...list.filter((x) => x.date !== p.date), { date: p.date, hasResult: !!p.result, updatedAt: r.at, updatedBy: null }]);
    });
  };
  useEffect(() => {
    if (!deliveryDate || draftFor !== deliveryDate) {
      flushDraft();
      return;
    }
    // 아무것도 안 한 날짜(목록만 본 날짜)는 저장하지 않는다
    if (!routed && tab === "list" && !draftList.some((x) => x.date === deliveryDate)) return;
    pendingDraft.current = {
      date: deliveryDate,
      tab,
      settings: { departTime, maxStops, maxSpanKm, tripsPerTruck, tripsOf, reloadMin, restFrom, restTo, restLen, endTime, depotIds, homeId, ...(pickedKey ? { driverIds: pickedKey.split(","), tonsOf } : {}) },
      result: routed
        ? {
            routed: routed.map(slimPath),
            routeService,
            saving,
            unassigned,
            approved,
            stopIds: [...routed.flatMap((v) => v.stops.map((x) => x.stopId)), ...unassigned.flatMap((u) => u.stopIds)].filter((x, i, a) => a.indexOf(x) === i).sort(),
          }
        : null,
    };
    const t = setTimeout(flushDraft, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryDate, draftFor, tab, departTime, maxStops, maxSpanKm, tripsPerTruck, tripsOf, depotIds, homeId, reloadMin, restFrom, restTo, restLen, endTime, routed, routeService, saving, unassigned, approved, pickedKey, tonsOf]);
  // 1초가 되기 전에 다른 화면으로 가거나 탭을 닫아도 남은 저장을 보낸다 (고른 기사님 · 설정이 사라지지 않게)
  const flushRef = useRef(flushDraft);
  useEffect(() => {
    flushRef.current = flushDraft;
  });
  useEffect(() => {
    const f = () => flushRef.current();
    window.addEventListener("pagehide", f);
    return () => {
      window.removeEventListener("pagehide", f);
      f();
    };
  }, []);
  /** [처음부터]: 이 날짜 하던 작업을 지운다 (확정 노선은 그대로) */
  async function restartDraft() {
    if (!window.confirm(`${dayLabel(deliveryDate)} 하던 작업(확정 안 한 운행 · 설정)을 지우고 처음부터 할까요? 확정한 운행은 그대로 둡니다.`)) return;
    pendingDraft.current = null;
    const r = await clearDraft(deliveryDate).catch(() => ({ ok: false as const, error: "지우지 못했습니다" }));
    if (!r.ok) return setError(r.error);
    setDraftList((list) => list.filter((x) => x.date !== deliveryDate));
    setDraftNote(null);
    setDraftWho(null);
    resetResult();
    autoResult.current = "";
    setTab("list");
  }

  // 확정 노선이 있는 날짜를 열면 배차 결과를 자동으로 만든다 (날짜마다 한 번, [배차]를 다시 누르지 않아도 확정 노선이 보이게).
  // 관리자 모드 [보내기 →](?date=…&send=1)도 이것으로 그 날짜 결과가 열린다.
  // 확정 노선의 배송지가 목록에 다 들어온 뒤에 돌린다 (없는 곳이 있으면 돌리지 않는다. 돌리면 그 확정이 풀림)
  // 날짜마다 한 번만 돈다 (autoResult). 목록·확정이 바뀔 때마다 다시 보도록 의존 목록을 두지 않는다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!deliveryDate || draftFor !== deliveryDate || autoResult.current === deliveryDate || routed || dbState === "loading" || !sheet || busy || !liveDayLocks.length) return;
    const keys = new Set(chosen.flatMap((x) => stopKeys(x)));
    const ready = dayLocks.every((l) => liveStops(l).every((x) => x.keys.some((k) => keys.has(k))));
    if (!ready && loading) return;
    autoResult.current = deliveryDate;
    const asked = askedSend.current;
    askedSend.current = false;
    if (asked) setTab("send");
    // 없는 곳은 아래 lockMissing 이 화면에 알린다
    if (!ready) return;
    void runDispatch(chosen);
  });

  /** 읽은 줄 → 아파트별로 묶기 → 그 날짜로 확정된 곳은 바로 배차 목록 → 주소를 좌표로 (엑셀 · 이력관리 같은 흐름) */
  async function applyParsed(view: ParsedSheet, from: { source: Sheet["source"]; fileName: string }, merge?: Sheet["merge"]) {
    // 확정 운행에 든 곳이 이 보기에 없으면 다른 쪽(이력관리 · 남겨 둔 엑셀 줄)에서 가져와 붙인다 ('…에서 가져옴')
    const res = borrowLocked(view, from.source, lockedQuoteNos(locks), { history: from.source === "excel" ? historyBase.current : null, saved: lockRows.current });
    const grouped = groupStops(res.rows);
    origRef.current = new Map(grouped.map((s) => [s.id, { address: s.address, weightKg: s.weightKg, unloadMethod: s.unloadMethod }]));
    const built = grouped.map((s) => withGov(withFix(withContact(withWindow(s, savedWindows), savedContacts), savedFixes), savedGov));
    // 엑셀에 확정 배송일이 적힌 곳은 그 날짜 배차 목록에 바로 넣는다 (고른 날짜면 지금 화면의 배차 목록).
    // 나머지는 대기 목록에서 클릭으로 넣는다.
    // 배차에서 이미 정해 둔 날짜(DB)가 있으면 그 값이 우선이다
    const auto = built.filter((s) => s.sheetDate && !confirmedDateOf(s, dates));
    const autoToday = auto.filter((s) => s.sheetDate === deliveryDate).length;
    if (auto.length) {
      setDates((prev) => {
        let next = prev;
        for (const d of [...new Set(auto.map((s) => s.sheetDate!))]) next = withStopDate(next, auto.filter((s) => s.sheetDate === d), d);
        return next;
      });
    }
    setSheet({
      source: from.source,
      fileName: from.fileName,
      sheetName: res.sheetName,
      rowCount: view.rows.length,
      hasOrderedMarks: res.hasOrderedMarks,
      missingColumns: res.missingColumns,
      dateColumn: res.deliveryDateColumn,
      autoToday,
      autoOther: auto.length - autoToday,
      forDate: deliveryDate,
      timeColumn: res.timeColumn,
      merge,
    });
    setDiffOpen(false);
    setOrderedOnly(res.hasOrderedMarks);
    setStops(built);
    setBusy(null);
    // 지금 배차 날짜 목록에 있는 곳의 주소를 먼저 바꾼다 (배차 계획을 바로 시작할 수 있게)
    const forToday = built.filter((s) => (confirmedDateOf(s, dates) ?? s.sheetDate) === deliveryDate);
    await geocodeAll(built, new Set(forToday.map((s) => s.address)));
  }

  async function geocodeAll(list: Stop[], firstAddrs: Set<string> = new Set()) {
    const all = [...new Set(list.filter((s) => !s.issues.includes("no-address")).map((s) => s.address))];
    const first = all.filter((a) => firstAddrs.has(a));
    const rest = all.filter((a) => !firstAddrs.has(a));
    const targets = [...first, ...rest];
    setGeo({ done: 0, total: targets.length, first: first.length, service: "", storable: false, failed: 0, apiError: null });
    let done = 0;
    let failed = 0;
    for (const part of [...chunk(first, GEOCODE_CHUNK), ...chunk(rest, GEOCODE_CHUNK)]) {
      const res = await withTimeout(geocodeAddresses(part), GEOCODE_TIMEOUT_MS, "시간 초과").catch((e: unknown) => ({
        service: "",
        storable: false,
        items: part.map((address) => ({ address, coord: null, regionId: null, matched: null, error: `주소 위치 찾기 ${e instanceof Error ? e.message : String(e)}` })),
      }));
      const byAddr = new Map(res.items.map((i) => [i.address, i]));
      setStops((prev) => prev.map((s) => (byAddr.has(s.address) ? applyGeocode(s, byAddr.get(s.address)!) : s)));
      done += part.length;
      failed += res.items.filter((i) => !i.coord).length;
      const apiError = res.items.find((i) => i.error)?.error ?? null;
      setGeo((g) => ({ done, total: targets.length, first: first.length, service: res.service, storable: res.storable, failed, apiError: g?.apiError ?? apiError }));
    }
  }

  // DB 에서 고친 값을 받았을 때: 지금 화면의 배송지에 입히고, 주소가 바뀐 곳만 위치를 다시 찾는다
  const refixRef = useRef<((fixes: SavedFixes) => void) | null>(null);
  refixRef.current = (fixes) => {
    const now = watchRef.current?.stops ?? [];
    const moved = now.map((x) => withFix(x, fixes)).filter((y, i) => y !== now[i] && y.address !== now[i].address);
    setStops((list) => list.map((x) => withFix(x, fixes)));
    if (moved.length) void geocodeAll(moved);
  };

  // 확인 필요에서 [반영]: 화면에 고치고, 견적번호별로 DB 에도 저장한다 (새로고침·다른 컴퓨터에서도 그대로)
  async function applyFix(stopId: string, fix: StopFix) {
    const s = stopById[stopId];
    if (!s) return;
    const orig = origRef.current.get(stopId) ?? { address: s.address, weightKg: s.weightKg, unloadMethod: s.unloadMethod };
    const keep = savedFixes[s.orders.map((o) => o.quoteNo || `row-${o.row}`).find((k) => savedFixes[k]) ?? ""];
    setSavedFixes((prev) =>
      setSavedFix(prev, s, { address: fix.address, unloadMethod: fix.unloadMethod, weightKg: fix.weightKg ?? keep?.weightKg }, orig),
    );
    let next: Stop = {
      ...s,
      address: fix.address,
      unloadMethod: fix.unloadMethod,
      weightKg: fix.weightKg ?? s.weightKg,
      weightFixed: fix.weightKg != null ? true : s.weightFixed,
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

  /** 출고지시서 비고: 이 곳 품목을 창고별로 ('A창고 제설제 · B창고 염화칼슘') */
  function depotNoteOf(stopId: string): string {
    const s = stopById[stopId];
    if (!s) return "";
    const by: Record<string, string[]> = {};
    for (const o of s.orders) {
      const id = lineDepotOf(lineDepots, o, depotIdSet, s.orders);
      const name = depotList.find((d) => d.id === id)?.name;
      if (name) (by[name] ??= []).push(o.item || "품목");
    }
    return Object.entries(by)
      .map(([n, items]) => `${n} ${[...new Set(items)].join(", ")}`)
      .join(" · ");
  }

  /**
   * 배차 계획 '출고 창고': 품목 줄마다 창고 고르기 (여러 줄 한 번에). 견적번호 + 품목으로 저장.
   * groups: 창고 id(null = 지우기) → 줄들. auto: 지난번 창고로 자동으로 채운 것 (직접 고르면 false 라 '지난번 창고' 표시가 사라짐)
   */
  function pickLineDepotGroups(groups: [string | null, { stopId: string; row: number }[]][], auto = false) {
    const changes: LineDepotChange[] = [];
    let next = lineDepots;
    const nextAuto = { ...lineAuto };
    for (const [depotId, lines] of groups)
      for (const l of lines) {
        const o = stopById[l.stopId]?.orders.find((x) => x.row === l.row);
        if (!o) continue;
        next = setLineDepot(next, o, depotId);
        const q = o.quoteNo || `row-${o.row}`;
        const row = { ...(nextAuto[q] ?? {}) };
        if (auto && depotId) row[lineKey(o)] = true;
        else delete row[lineKey(o)];
        nextAuto[q] = row;
        if (!auto && depotId) setLastDepots((p) => ({ ...p, [lineKey(o)]: depotId }));
        if (o.quoteNo) changes.push({ quoteNo: o.quoteNo, lineKey: lineKey(o), depotId, auto: auto && !!depotId });
      }
    setLineDepots(next);
    setLineAuto(nextAuto);
    if (changes.length)
      void saveLineDepots(changes)
        .then((r) => !r.ok && setError(r.error))
        .catch(() => setError("출고 창고를 저장하지 못했습니다"));
  }

  const pickLineDepots = (lines: { stopId: string; row: number }[], depotId: string | null) => pickLineDepotGroups([[depotId, lines]]);

  // 창고를 안 고른 줄은 같은 품목 · 규격을 지난번에 보낸 창고로 채운다 ('지난번 창고' 표시, 담당자가 확인). 확정한 운행에 든 곳은 안 건드린다
  useEffect(() => {
    if (!lineLoaded || !depotIdSet.size) return;
    const fill = autoFillLines(lineDepots, lastDepots, chosen, depotIdSet, (s) => !!lockOfStop(dayLocks, s));
    const groups = Object.entries(fill);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 불러온 뒤 한 번 채우고, 채운 줄은 다시 안 잡혀 반복되지 않는다
    if (groups.length) pickLineDepotGroups(groups, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineLoaded, lineDepots, lastDepots, chosen, depotIdSet, dayLocks]);

  /** 약속 시간대 바꾸기. null 이면 직접 정한 값을 지우고 엑셀·메모 값으로 */
  function setWindow(id: string, w: TimeWindow | null) {
    const s = stopById[id];
    if (!s) return;
    const next = setSavedWindow(savedWindows, s, w);
    setSavedWindows(next);
    setStops((prev) => prev.map((x) => (x.id === id ? withWindow(x, next) : x)));
    resetResult();
  }

  /** 배송지 담당자 바꾸기. 비우면 엑셀·이력관리 값으로 */
  function setContact(id: string, name: string | null) {
    const s = stopById[id];
    if (!s) return;
    const next = setSavedContact(savedContacts, s, name);
    setSavedContacts(next);
    setStops((prev) => prev.map((x) => (x.id === id ? withContact(x, next) : x)));
  }

  /** 배차 결과에서 약속 시간 바꾸기: 다시 배차하지 않고 도착 예정·늦음만 다시 계산한다 */
  function setWindowInResult(id: string, w: TimeWindow | null) {
    const s = stopById[id];
    if (!s) return;
    const next = setSavedWindow(savedWindows, s, w);
    setSavedWindows(next);
    setStops((prev) => prev.map((x) => (x.id === id ? withWindow(x, next) : x)));
    setApproved(false);
  }

  /** 관공서 표시 켜기 · 끄기. 혼자 가는 운행 · 큰 차만이 되므로 배차 결과를 다시 만든다 */
  function setGov(id: string, on: boolean) {
    const s = stopById[id];
    if (!s) return;
    const next = setSavedGov(savedGov, s, on);
    setSavedGovState(next);
    setStops((prev) => prev.map((x) => (x.id === id ? withGov(x, next) : x)));
    resetResult();
  }

  function setUnload(id: string, minutes: number) {
    setStops((prev) => prev.map((s) => (s.id === id ? { ...s, unloadMin: minutes } : s)));
    setApproved(false);
  }

  /**
   * dropOk: 확정 노선에 든 곳이 목록에 없어 확정이 풀리는 것을 이미 물어봤으면 true (다시 묻지 않음).
   * 확정은 말없이 풀지 않는다: 풀리게 되면 먼저 묻고(아니면 배차하지 않음), 링크를 보낸 기사면 링크도 끌지 묻는다.
   */
  async function runDispatch(selection: Stop[], lockList: LockedTrip[] = dayLocks, dropOk = false) {
    setError(null);
    // 확정한 노선은 그대로 두고, 나머지 배송지만 다시 묶는다 (_lib/locks.ts)
    let lockRes = resolveLocks(lockList, selection);
    if (lockRes.dropped > 0) {
      const keptSet = new Set(lockRes.kept);
      const dropped = lockList.filter((l) => !keptSet.has(l));
      const have = new Set(selection.flatMap((x) => stopKeys(x)));
      const missing = [
        ...new Set(
          dropped.flatMap((l) =>
            liveStops(l).filter((x) => !x.keys.some((k) => have.has(k))).map((x) => stops.find((st) => stopKeys(st).some((k) => x.keys.includes(k)))?.apartment ?? "이름 모름"),
          ),
        ),
      ];
      const tripNames = dropped.map((l) => `${l.driverName} ${l.tripNo}번째 운행`).join(", ");
      if (
        !dropOk &&
        !window.confirm(`확정한 운행에 든 곳이 지금 ${md(deliveryDate)} 목록에 없습니다: ${missing.join(", ")}

${tripNames} 확정을 풀고 다시 짤까요?
(취소하면 배차하지 않습니다. 그 곳을 다시 이 날짜로 넣으면 확정 운행 그대로 짜집니다)`)
      )
        return;
      // 이미 링크를 보낸 기사면 링크도 끌지 묻는다 (안 끄면 확정은 풀렸는데 링크만 남는다)
      const office = await loadOffice(deliveryDate).catch(() => null);
      const sentTrucks = [...new Set(dropped.map((l) => l.truckId))].filter((t) => office?.ok && office.state.links.some((x) => x.truckId === t));
      if (sentTrucks.length) {
        const names = sentTrucks.map((t) => dropped.find((l) => l.truckId === t)!.driverName).join(", ");
        if (
          window.confirm(`${names} 기사님께는 이미 링크를 보냈습니다.

링크도 끌까요? 끄면 기사님 화면에 '취소된 운행'이 보입니다.
(링크는 기사님별 하루 하나라, 그 기사님의 ${md(deliveryDate)} 운행이 모두 취소됩니다. 이미 출발한 운행은 그대로 둡니다)`)
        ) {
          const left: string[] = [];
          for (const t of sentTrucks) {
            const r = await cancelConfirmed(deliveryDate, t, mode);
            if (r.ok) left.push(...r.kept);
            else setError(`링크를 끄지 못했습니다: ${r.error}`);
          }
          // 그 기사의 이 날 확정은 서버에서 같이 풀렸다 → 화면도 같게
          lockRes = resolveLocks(
            lockRes.kept.filter((l) => !sentTrucks.includes(l.truckId)),
            selection,
          );
          await reloadLinks();
          if (left.length) window.alert(`이미 출발한 운행은 그대로 뒀습니다: ${left.join(", ")}
관리자 모드에서 처리하세요.`);
        }
      }
      updateDayLocks(lockRes.kept);
    }
    setApproved(false);
    setFocusId(null);
    const lockedTrips = lockRes.trips;
    setLockDropped(lockList.length - lockRes.kept.length);
    const free = remainingStops(selection, lockedTrips);
    const best = planVehicles(free, { depot: baseDepot.coord, maxStops, maxSpanKm });
    const base = planVehicles(free, { depot: baseDepot.coord, maxStops, maxSpanKm, optimize: false });
    setSaving({ vehicles: base.vehicles.length - best.vehicles.length, km: Math.round((base.totalLengthM - best.totalLengthM) / 1000), baseVehicles: base.vehicles.length });
    if (best.vehicles.length === 0 && lockedTrips.length === 0) {
      setRouted(null);
      return;
    }
    const byId = Object.fromEntries(selection.map((s) => [s.id, s]));
    const rules = { tripsPerTruck, tripsOf, reloadMin, endMin: toMinutes(endTime), rest };
    // 오늘 나오는 기사 + 확정 노선의 기사 (꺼 두었거나 목록에서 지웠어도 확정 노선은 그 기사가 간다)
    const active: Driver[] = planDrivers.filter((d) => d.active || lockedTrips.some((t) => t.truckId === d.id));
    for (const t of lockedTrips) {
      if (!active.some((d) => d.id === t.truckId)) active.push({ id: t.truckId, name: t.driverName, capacityKg: t.capacityKg, regions: [], active: true });
    }
    // 배차 계획 탭과 같은 노선 (기사 차 톤수에 맞춰 권역별 한도를 고른 것)
    let trips = free.length > 0 ? buildPlan({ stops: free, drivers: planDrivers, rules, maxStops, maxSpanKm, departMin, isUrgent: (id) => !!urgency[id]?.urgent, roadM, depot: baseDepot.coord }).trips : [];

    // 1) 노선마다 실제 길을 받는다. 노선 길은 어느 기사가 가든 같다 (routeKit).
    //    TMAP 이면 화물차 기준(차 톤수로 크기). 약속 시간이 없는 노선은 방문 순서도 TMAP 이 정한다.
    //    확정 노선은 순서를 바꾸지 않고 길만 새로 받는다 (경로는 저장하지 않으므로).
    //    배차 계획 탭에서 이미 받은 경로는 그대로 쓴다 (같은 열쇠 = 같은 노선). TMAP 이 실패해 어림으로 받은 것만 다시.
    const lockedIds = new Set(lockedTrips.map((t) => t.id));
    const cache: Record<string, CachedRoute> = Object.fromEntries(
      // 사용량 부족으로 다른 길을 받은 것은 그대로 둔다 (다시 불러도 한도가 없어서)
      Object.entries(freshRoutes(routeCache)).filter(([, c]) => !(c.source === "estimate" && !c.quota && c.service === "TMAP 화물차 경로")),
    );
    const got: Record<string, CachedRoute> = {};
    let service = Object.values(cache)[0]?.service ?? "";
    const kitOf = () =>
      routeKit(
        cache,
        byId,
        // 확정 노선은 그 기사 차 크기, 새 노선은 오늘 기사 중 이 톤수 차의 가장 큰 값 (누가 가도 지나갈 수 있게)
        (v) => (lockedIds.has(v.id) ? truckSizeOf(drivers.find((d) => d.id === v.truckId)) : largestTruckFor(active, v.capacityKg ?? (v.type === "5톤" ? 5000 : 4500))),
        (v) => lockedIds.has(v.id) || hasWindowOf(v, byId),
        deliveryDate,
        departMin,
        baseDepot.coord,
      );
    let kit = kitOf();
    async function fetchNeeds(needs: RouteNeed[], label: string) {
      let done = 0;
      for (const part of chunk(needs, ROUTE_CHUNK)) {
        setRouteProgress(`${label}… 운행 ${done}/${needs.length}`);
        const res = await routeVehicles(part.map((x) => ({ ...x.req, id: x.key })));
        service = res.service;
        const meta = new Map(part.map((x) => [x.key, x]));
        for (const r of res.routes) cache[r.id] = got[r.id] = { ...r, service: res.service, base: meta.get(r.id)?.base, slot: meta.get(r.id)?.slot, at: Date.now() };
        done += part.length;
      }
      kit = kitOf();
    }
    const uniq = (list: (RouteNeed | undefined)[]) => [...new Map(list.filter((x): x is RouteNeed => !!x).map((x) => [x.key, x])).values()];
    await fetchNeeds(uniq([...lockedTrips, ...trips].map((v) => kit.find(v).need)), "운행 계산 중");

    // TMAP 이 방문 순서를 바꿨으면 그 순서로 (화물차 기준). 확정 노선은 그대로.
    for (let i = 0; i < trips.length; i++) {
      const order = kit.find(trips[i]).route?.order;
      if (!order) continue;
      const byStop = new Map(trips[i].stops.map((s) => [s.stopId, s]));
      const stops = order.map((id) => byStop.get(id)).filter((x): x is PlannedVehicle["stops"][number] => !!x);
      if (stops.length === trips[i].stops.length) trips[i] = { ...trips[i], stops };
    }
    // 화물차 경로가 승용차 도로 거리보다 30% 넘게 길면 표시
    const detourOf = (v: PlannedVehicle, legs: { distanceM: number }[]) => {
      if (!roadM) return undefined;
      const pts = [baseDepot.coord, ...v.stops.map((s) => byId[s.stopId].coord!), baseDepot.coord];
      let car = 0;
      for (let i = 1; i < pts.length; i++) car += roadM(pts[i - 1], pts[i]);
      const truck = legs.reduce((sum, l) => sum + l.distanceM, 0);
      const pct = car > 0 ? Math.round((truck / car - 1) * 100) : 0;
      return pct > 30 ? pct : undefined;
    };

    // 2) 실제 걸리는 시간으로 기사와 노선 순서를 정한다 (긴급 노선 먼저, 마감 안에 돌아오게).
    //    약속 시간대가 있으면 기다리는 시간까지 넣어 계산하고, 약속에 늦는 기사는 뒤로 친다.
    //    2노선부터는 그 노선이 출발하는 시각대 교통으로 길을 다시 받아 한 번 더 정한다 (최대 2번).
    const unloadsOf = (v: PlannedVehicle) => v.stops.map((s) => byId[s.stopId].unloadMin ?? DEFAULT_UNLOAD_MIN);
    const routeAt = (v: PlannedVehicle, start: number) => kit.find(v, start).route!;
    // 아직 길을 안 받은 운행(방금 합친 운행)은 도로 거리로 어림한다 (합칠지 볼 때만. 합치면 길을 받고 다시 계산)
    const legMin = (a: LatLng, b: LatLng) => (roadM ? Math.round(roadMinutes(roadM(a, b))) : Math.round(estimateLeg(a, b).durationMin * DRIVE_MARGIN));
    const estLegs = (v: PlannedVehicle) => {
      const pts = [baseDepot.coord, ...v.stops.map((s) => byId[s.stopId].coord!), baseDepot.coord];
      return pts.slice(1).map((p, i) => ({ distanceM: 0, durationMin: legMin(pts[i], p) }));
    };
    const legsAt = (v: PlannedVehicle, start: number) => kit.find(v, start).route?.legs ?? estLegs(v);
    const tl = (v: PlannedVehicle, start: number, spot: RestSpot | null = null) => timeline(start, legsAt(v, start), unloadsOf(v), v.stops.map((s) => byId[s.stopId].timeWindow), spot);
    const lengthOf = (ids: string[]) => {
      const pts = [baseDepot.coord, ...ids.map((id) => byId[id].coord!), baseDepot.coord];
      return pts.slice(1).reduce((m, p, i) => m + legMin(pts[i], p), 0);
    };
    const lockedById = Object.fromEntries(lockedTrips.map((t) => [t.id, t]));
    let tripById = Object.fromEntries(trips.map((v) => [v.id, v]));
    let asg: ReturnType<typeof assignTripsUrgentIfShort>;
    let starts: Record<string, number> = {};
    for (let round = 0; ; round++) {
      // 확정 노선이 있는 기사는 그 노선들이 끝나고 돌아온 뒤부터 새 노선을 받는다
      // 확정 노선만으로 하루를 짜 본다 (그 안에서 이미 쉬었으면 새 노선에서는 안 쉼)
      const lockedSched = daySchedule(
        lockedTrips,
        departMin,
        reloadMin,
        rest,
        (id, dep, spot) => tl(lockedById[id], dep, spot),
        (id) => pinFrom(lockList, lockedById[id].truckId, lockedById[id].tripNo),
      );
      const lockedDepart = Object.fromEntries(Object.entries(lockedSched).map(([id, x]) => [id, x.start]));
      const taken: Record<string, { trips: number; endMin: number; restDone: boolean }> = {};
      for (const t of lockedTrips) {
        const x = lockedSched[t.id];
        const back = tl(t, x.start, x.spot).back;
        const restDone = lockedTrips.some((o) => o.truckId === t.truckId && (lockedSched[o.id].spot || lockedSched[o.id].depotRest));
        if (!taken[t.truckId] || t.tripNo > taken[t.truckId].trips) taken[t.truckId] = { trips: t.tripNo, endMin: back, restDone };
      }
      const asgOpts = {
        departMin,
        durationOf: (v: PlannedVehicle, start: number) => tl(v, start).back - start,
        urgentCount: (v: PlannedVehicle) => v.stops.filter((s) => urgency[s.stopId]?.urgent).length,
        windowOf: (v: PlannedVehicle) => tripWindow(v, byId),
        windowCost: (v: PlannedVehicle, start: number) => windowCostOf(tl(v, start)),
        timelineOf: tl,
        taken,
      };
      // 노선이 남지 않게: 오늘 기사로 다 못 보내면 "추가 기사"(5톤)를 필요한 만큼 넣어 다시 배정한다.
      // 담당자가 결과를 보고 실제 기사를 늘리거나(배차 계획) 그 아파트를 다른 날로 옮긴다.
      asg = assignTripsUrgentIfShort(trips, active, rules, asgOpts);
      // 마지막으로 나눈 뒤에도 같은 기사 운행 둘이 한 차에 다 실리면 합친다 (계획 때와 기사가 달라졌을 수 있어서)
      const merged = mergeSameDriver(trips, asg, (list) => assignTripsUrgentIfShort(list, active, rules, asgOpts), lengthOf, maxStops, spanCheck(maxSpanKm, (id) => byId[id]?.coord, roadM ?? undefined));
      if (merged.trips.length < trips.length && round < 4) {
        trips = merged.trips;
        tripById = Object.fromEntries(trips.map((v) => [v.id, v]));
        await fetchNeeds(uniq(trips.map((v) => kit.find(v).need)), "합친 운행 계산 중");
        continue;
      }
      if (asg.unassigned.length > 0) asg = assignTripsUrgentIfShort(trips, active, rules, { ...asgOpts, grow: { capacityKg: 5000 } });
      starts = { ...lockedDepart, ...tripStartsOf(asg, tripById, departMin, reloadMin, asgOpts.durationOf, taken, { rest, tl }) };
      const later = uniq(Object.entries(starts).map(([id, start]) => kit.find(lockedById[id] ?? tripById[id], start).need));
      if (!later.length || round >= 2) break;
      await fetchNeeds(later, "2번째 운행부터 출발 시각 교통으로 다시 계산 중");
    }
    if (Object.keys(got).length) setRouteCache((c) => ({ ...c, ...got }));
    setAddedDrivers(asg.trucks.filter((k) => k.id.startsWith("추가-") && k.trips.length > 0).length);
    const toRouted = (v: PlannedVehicle, a: { truckId: string; name: string; capacityKg: number; tripNo: number }, locked: boolean): RoutedVehicle => {
      const r = routeAt(v, starts[v.id] ?? departMin);
      // 그 시각대 경로가 방문 순서를 바꿨으면 그 순서로 (legs 가 그 순서 기준)
      const byStop = new Map(v.stops.map((s) => [s.stopId, s]));
      const inOrder = (r.order ?? []).map((id) => byStop.get(id)).filter((x): x is PlannedVehicle["stops"][number] => !!x);
      return {
        ...v,
        stops: !locked && inOrder.length === v.stops.length ? inOrder : v.stops,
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
        quota: r.quota,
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
    setTab((t) => (t === "send" ? t : "result"));
  }

  /** 그날 확정 노선을 바꾼다 (DB 저장은 위 저장 효과가 한다) */
  function updateDayLocks(list: LockedTrip[]): LockedTrip[] {
    const date = deliveryDate;
    setLocks((prev) => {
      const next = { ...prev, [date]: list };
      if (list.length === 0) delete next[date];
      return next;
    });
    return list;
  }

  // 결과에서 [확정] / [확정 풀기]: 다시 배차하지 않고 표시만 바꾼다.
  function toggleLock(v: RoutedVehicle) {
    if (!routed || !v.truckId || v.tripNo == null) return;
    if (v.locked) {
      const next = unlockTrip(dayLocks, v.truckId, v.tripNo);
      updateDayLocks(next);
      setRouted(routed.map((x) => ({ ...x, locked: isLocked(next, x.truckId, x.tripNo) })));
      return;
    }
    // 이 노선과 같은 기사의 앞 노선도 함께 확정된다 (lockTrip)
    requestLock(routed.filter((x) => !x.locked && x.truckId === v.truckId && x.tripNo != null && x.tripNo <= v.tripNo!).map((x) => x.id));
  }

  // ── 확정할 때 약속 확인: 약속을 못 지키는 곳이 0곳이어야 확정. 아니면 창을 띄운다 ──
  type LateStop = { vid: string; stopId: string; apt: string; driver: string; promise: string; arrive: number };
  function lateOf(ids: string[]): LateStop[] {
    const out: LateStop[] = [];
    for (const v of routed ?? []) {
      if (!ids.includes(v.id)) continue;
      const t = timeline(departOf[v.id] ?? departMin, v.legs, v.stops.map((s) => stopById[s.stopId]?.unloadMin ?? DEFAULT_UNLOAD_MIN), v.stops.map((s) => stopById[s.stopId]?.timeWindow), sched[v.id]?.spot);
      v.stops.forEach((s, i) => {
        const st = stopById[s.stopId];
        if (st && t.late[i] > 0) out.push({ vid: v.id, stopId: s.stopId, apt: st.apartment, driver: `${v.driverName ?? tripLabel(v.id)}${v.tripNo != null ? ` · ${v.tripNo}번째 운행` : ""}`, promise: windowLabel(st.timeWindow), arrive: t.arrive[i] });
      });
    }
    return out;
  }
  const [lateAsk, setLateAsk] = useState<{ ids: string[]; reason: string | null; other: string } | null>(null);
  const LATE_REASONS = ["아파트에 늦는다고 알림", "늦어도 괜찮다고 함"];

  /** 확정 요청: 약속을 다 지키면 바로 확정, 아니면 창 */
  function requestLock(ids: string[]) {
    if (!ids.length) return;
    if (!lateOf(ids).length) doLock(ids, {});
    else setLateAsk({ ids, reason: null, other: "" });
  }

  /** 확정. lateOk = 배송지 id → [이대로 확정] 이유 */
  function doLock(ids: string[], lateOk: Record<string, string>) {
    if (!routed) return;
    let next = dayLocks;
    for (const v of routed) if (ids.includes(v.id) && !v.locked && v.truckId && v.tripNo != null) next = lockTrip(next, routed, v, stopById, lateOk, (x) => sched[x.id]?.start ?? departOf[x.id]);
    updateDayLocks(next);
    const after = routed.map((x) => ({ ...x, locked: isLocked(next, x.truckId, x.tripNo) }));
    setRouted(after);
    setLateAsk(null);
    // 다 확정했고 못 넣은 곳이 없으면 [확정 목록]으로 넘어간다 (이 날짜는 날짜 목록에서 빠진다)
    if (after.length && after.every((x) => x.locked) && !unassigned.length) setTab("send");
  }

  /** 링크에 넣을 [이대로 확정] 이유: 그날 확정 노선에 저장된 값 */
  function lateOkOf(stopId: string): string | undefined {
    const st = stopById[stopId];
    if (!st) return undefined;
    const keys = stopKeys(st);
    for (const l of dayLocks) for (const x of l.stops) if (x.lateOk && x.keys.some((k) => keys.includes(k))) return x.lateOk;
    return undefined;
  }

  // 결과에서 손으로 고치기 (순서 바꾸기·다른 노선으로 옮기기). 다시 배차하지 않고 바뀐 노선만 길을 새로 받는다.
  const [editing, setEditing] = useState(false);
  async function applyEdit(next: RoutedVehicle[], changed: string[]) {
    if (!routed) return;
    setError(null);
    setEditing(true);
    try {
      const targets = next.filter((v) => changed.includes(v.id));
      const res = targets.length
        ? await routeVehicles(
            targets.map((v) => ({
              id: v.id,
              points: [baseDepot.coord, ...v.stops.map((s) => stopById[s.stopId].coord!), baseDepot.coord],
              stopIds: v.stops.map((s) => s.stopId),
              capacityKg: v.capacityKg ?? 5000,
              truck: truckSizeOf(drivers.find((d) => d.id === v.truckId)),
              keepOrder: true,
              // 그 노선이 실제로 출발하는 시각대 교통으로 (2노선이면 1노선 복귀 뒤)
              startAt: startAtOf(deliveryDate, slotOf(departOf[v.id] ?? departMin)),
            })),
          )
        : { routes: [] };
      const byId = new Map(res.routes.map((r) => [r.id, r]));
      const out = next.map((v) => {
        const r = byId.get(v.id);
        // 새로 받은 길은 기준 출발지 기준이라 받아 둔 첫 · 마지막 구간을 버린다 (applyDepots 가 다시 맞춤)
        return r ? { ...v, legs: r.legs, path: r.path, source: r.source, error: r.error, quota: r.quota, truckDetourPct: undefined, depotBase: undefined } : v;
      });
      // 확정 노선을 고쳤으면 확정 내용도 지금 노선대로
      const locks = refreshLocks(dayLocks, out, stopById);
      updateDayLocks(locks);
      setRouted(out.map((v) => ({ ...v, locked: isLocked(locks, v.truckId, v.tripNo) })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "길을 다시 받지 못했습니다.");
    } finally {
      setEditing(false);
    }
  }

  const confirmLockedEdit = (v?: RoutedVehicle) =>
    !v?.locked || window.confirm(`${tripLabel(v.id)}은(는) 확정한 운행입니다. 전화로 맞춘 시간이 바뀔 수 있습니다.

그래도 고칠까요?`);

  function reorderStop(tripId: string, i: number, dir: -1 | 1) {
    if (!routed || editing) return;
    const v = routed.find((x) => x.id === tripId);
    if (!confirmLockedEdit(v)) return;
    const r = moveInTrip(routed, tripId, i, dir);
    if (r.changed.length) void applyEdit(r.trips, r.changed);
  }

  function moveStop(fromId: string, i: number, toId: string) {
    if (!routed || editing) return;
    const from = routed.find((x) => x.id === fromId);
    const to = routed.find((x) => x.id === toId);
    if (!confirmLockedEdit(from) || !confirmLockedEdit(to)) return;
    // 지하(독차)는 다른 곳과 한 운행에 섞지 않는다 (3차 미팅)
    const moving = stopById[from?.stops[i]?.stopId ?? ""];
    if (to && ((moving && soloOf(moving) && to.stops.length > 0) || soloOfTrip(to, stopById))) {
      setNotice(SOLO_BLOCK);
      return;
    }
    const r = moveToTrip(routed, fromId, i, toId, (id) => stopById[id].coord!, baseDepot.coord);
    if (!r.changed.length) return;
    if (r.overKg > 0 && !window.confirm(`${toId}에 ${formatKg(r.overKg)}이 더 실려 차 톤수를 넘습니다.

그래도 옮길까요?`)) return;
    void applyEdit(r.trips, r.changed);
  }

  // [이 노선 다시 짜기]: 약속 시간에 맞춰 이 노선 순서만 다시 정하고 길을 새로 받는다
  function replanTrip(tripId: string) {
    if (!routed || editing) return;
    const v = routed.find((x) => x.id === tripId);
    if (!v || !confirmLockedEdit(v)) return;
    const legMin = roadM
      ? (a: Parameters<typeof roadM>[0], b: Parameters<typeof roadM>[0]) => Math.round(roadMinutes(roadM(a, b)))
      : (a: Parameters<typeof estimateLeg>[0], b: Parameters<typeof estimateLeg>[0]) => Math.round(estimateLeg(a, b).durationMin * DRIVE_MARGIN);
    const re = reorderTrip(v, stopById, departOf[v.id] ?? departMin, legMin);
    const same = re.stops.every((s, i) => s.stopId === v.stops[i]?.stopId);
    if (same) {
      setNotice(`${tripLabel(v.id)}: 지금 순서가 약속 시간에 가장 잘 맞습니다. 기사·출발 시각을 바꿔 보세요.`);
      return;
    }
    void applyEdit(
      routed.map((x) => (x.id === tripId ? { ...x, stops: re.stops, edited: true } : x)),
      [tripId],
    );
  }

  // 노선을 다른 기사에게 (길은 그대로, 출발 시각만 그 기사의 앞 노선 뒤로)
  function reassign(tripId: string, driverId: string) {
    if (!routed || editing) return;
    const v = routed.find((x) => x.id === tripId);
    const d = dayDrivers.find((x) => x.id === driverId);
    if (!v || !d || !confirmLockedEdit(v)) return;
    // 관공서는 큰 차(25톤)만, 큰 차는 관공서만 (막지는 않고 묻는다)
    const gov = soloOfTrip(v, stopById) === "관공서";
    if (gov !== isBigTruck(d.capacityKg) && !window.confirm(gov ? `관공서 운행은 큰 차(25톤) 기사님이 가요. ${d.name}(${tonLabel(d.capacityKg)})에게 줄까요?` : `${d.name}(${tonLabel(d.capacityKg)})은 관공서용 큰 차예요. 이 운행을 줄까요?`)) return;
    const r = reassignTrip(routed, tripId, d);
    if (r.overKg > 0 && !window.confirm(`${d.name}의 차(${tonLabel(d.capacityKg)})보다 ${formatKg(r.overKg)} 더 실려 있습니다.

그래도 바꿀까요?`)) return;
    const locks = refreshLocks(dayLocks, r.trips, stopById);
    updateDayLocks(locks);
    setRouted(r.trips.map((x) => ({ ...x, locked: isLocked(locks, x.truckId, x.tripNo) })));
  }

  // 대기 목록의 아파트를 이 노선에 넣는다 (그 날짜로 확정하고, 바뀐 노선만 길을 새로 받는다)
  function addStop(tripId: string, stopId: string) {
    if (!routed || editing) return;
    const v = routed.find((x) => x.id === tripId);
    const s = stopById[stopId];
    if (!v || !s?.coord || !confirmLockedEdit(v)) return;
    if (soloOf(s) || soloOfTrip(v, stopById)) {
      setNotice(SOLO_BLOCK);
      return;
    }
    const coordOf = (id: string) => stopById[id].coord!;
    const r = addToTrip(routed, tripId, { stopId, pieceKg: s.weightKg }, coordOf, baseDepot.coord);
    if (!r.changed.length) return;
    if (r.overKg > 0 && !window.confirm(`${tripLabel(tripId)}에 ${formatKg(r.overKg)}이 더 실려 차 톤수를 넘습니다.

그래도 넣을까요?`)) return;
    const next = withStopDate(dates, [s], deliveryDate);
    setDates(next);
    void applyEdit(r.trips, r.changed);
  }

  // 노선에 넣을 수 있는 대기 목록 아파트: 노선의 모든 곳과 근교 거리(직선) 안, 노선 첫 곳에서 가까운 순 20곳.
  // 권역은 보지 않는다. 지하(독차)는 넣지 않고, 독차 노선에는 아무것도 넣지 않는다
  const candidatesFor = (v: RoutedVehicle): Stop[] => {
    const first = stopById[v.stops[0]?.stopId]?.coord;
    if (!first || soloOfTrip(v, stopById)) return [];
    const coords = v.stops.map((x) => stopById[x.stopId]?.coord).filter((c): c is NonNullable<typeof c> => !!c);
    return waiting
      .filter((s) => s.coord && s.issues.length === 0 && !soloOf(s) && coords.every((c) => distanceM(c, s.coord!) <= maxSpanKm * 1000))
      .sort((a, b) => distanceM(first, a.coord!) - distanceM(first, b.coord!))
      .slice(0, 20);
  };
  const [onlyLocked, setOnlyLocked] = useState(false);
  // 배차 결과 탭을 열면 결과 상자를 화면 맨 위(머리 줄 아래)로 맞춘다. 그 뒤로는 노선 목록만 굴러간다 (큰 화면만)
  const resultBox = useRef<HTMLElement>(null);
  const hasResult = !!routed;
  useEffect(() => {
    if (tab !== "result" || !hasResult || window.innerWidth < 1024) return;
    const el = resultBox.current;
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 72, behavior: "smooth" });
  }, [tab, hasResult]);

  // 결과에서 [제외]: 아파트가 안 된다고 하면 이 날 목록에서 빼고 남은 곳으로 다시 배차한다.
  // 확정 노선에 있는 곳이면 먼저 묻고, 그 노선(과 같은 기사의 뒤 노선) 확정을 푼다.
  async function excludeAndRerun(stopId: string) {
    const s = stopById[stopId];
    if (!s) return;
    let lockList = dayLocks;
    const lock = lockOfStop(lockList, s);
    if (lock) {
      const ok = window.confirm(`${s.apartment}은(는) 확정한 운행(${lock.driverName} · ${lock.tripNo}번째 운행)에 있습니다.\n\n이 운행과 이 기사의 뒤 운행 확정을 풀고 뺄까요?`);
      if (!ok) return;
      lockList = updateDayLocks(unlockTrip(lockList, lock.truckId, lock.tripNo));
    }
    const next = withStopDate(dates, [s], null);
    setDates(next);
    await runDispatch(readyStops.filter((x) => confirmedDateOf(x, next) === deliveryDate), lockList);
    setNotice(`${s.apartment}: 대기 목록으로 돌아감 · 남은 곳으로 운행 다시 짬`);
  }

  // 노선별 일정: 같은 기사의 2노선은 1노선이 돌아와 다시 실은 뒤 출발. 휴식은 범위 안에서 약속에 지장 없는 자리 (fleet.daySchedule)
  // 창고 상차 시간 (열기 전 · 점심이면 기다림): 기다린 만큼 첫 구간이 길어진다 = 그만큼 늦게 출발한 것과 같다 (depots.ts depotTimes)
  const depotWaitOf = (v: RoutedVehicle, dep: number) => depotTimes(dep, v.depotVisits, depotList, reloadMin);
  const tlOfRouted = (byId: Record<string, RoutedVehicle>) => (id: string, dep: number, spot: RestSpot | null) => {
    const v = byId[id];
    const w = depotWaitOf(v, dep).wait;
    const legs = w && v.legs.length ? [{ ...v.legs[0], durationMin: v.legs[0].durationMin + w }, ...v.legs.slice(1)] : v.legs;
    return timeline(dep, legs, v.stops.map((s) => stopById[s.stopId]?.unloadMin ?? DEFAULT_UNLOAD_MIN), v.stops.map((s) => stopById[s.stopId]?.timeWindow), spot);
  };
  const sched = useMemo(() => {
    if (!routed) return {} as Record<string, TripSchedule>;
    const byId = Object.fromEntries(routed.map((v) => [v.id, v]));
    return daySchedule(routed, departMin, reloadMin, rest, tlOfRouted(byId), (id) => (byId[id].locked ? pinFrom(dayLocks, byId[id].truckId, byId[id].tripNo) : undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pinFrom · tlOfRouted 는 dayLocks · office · stopById 로만 바뀐다
  }, [routed, departMin, reloadMin, rest, stopById, dayLocks, office, depotList]);
  // 고정 출발 시각에 못 나가는 운행 (앞 운행이 늦게 옴)
  const pinLate = useMemo(
    () => (routed ?? []).filter((v) => sched[v.id]?.pinned != null && sched[v.id].start > sched[v.id].pinned!).map((v) => ({ v, planned: sched[v.id].pinned!, can: sched[v.id].start })),
    [routed, sched],
  );
  // 출발 시각: 창고에서 기다리면 그만큼 늦게 (확정 때 저장하는 출발 시각은 sched.start 그대로)
  const depotNotes = useMemo(() => {
    const out: Record<string, ReturnType<typeof depotTimes>> = {};
    for (const v of routed ?? []) if (sched[v.id]) out[v.id] = depotTimes(sched[v.id].start, v.depotVisits, depotList, reloadMin);
    return out;
  }, [routed, sched, depotList, reloadMin]);
  const departOf = useMemo(() => Object.fromEntries(Object.entries(sched).map(([id, x]) => [id, x.start + (depotNotes[id]?.wait ?? 0)])), [sched, depotNotes]);
  // 운행마다 창고에서 싣는 배달지 번호 (창고 id → 1부터. 품목 줄 창고대로). 운행 카드 '①② 싣기' · 기사 링크
  const depotLoads = useMemo(() => {
    const out: Record<string, Record<string, number[]>> = {};
    for (const v of routed ?? []) {
      const m: Record<string, number[]> = {};
      v.stops.forEach((p, i) => {
        const s = stopById[p.stopId];
        if (s) for (const id of stopDepotIds(lineDepots, s, depotIdSet)) (m[id] ??= []).push(i + 1);
      });
      out[v.id] = m;
    }
    return out;
  }, [routed, stopById, lineDepots, depotIdSet]);
  // 운행마다 창고에서 실을 품목 글 (창고 id → '제설제 20kg × 100포'…). 기사 화면 '먼저 창고에서 싣기'
  const depotItems = useMemo(() => {
    const out: Record<string, Record<string, string[]>> = {};
    for (const v of routed ?? [])
      out[v.id] = tripLoadItems(
        lineDepots,
        v.stops.flatMap((p) => (stopById[p.stopId] ? [{ stop: stopById[p.stopId], pieceKg: p.pieceKg }] : [])),
        depotIdSet,
      );
    return out;
  }, [routed, stopById, lineDepots, depotIdSet]);
  const truckCount = routed ? new Set(routed.map((v) => v.truckId ?? v.id)).size : 0;
  // 약속 시간에 늦는 곳
  const lateStops = useMemo(() => {
    if (!routed) return 0;
    let n = 0;
    for (const v of routed) {
      const t = timeline(departOf[v.id] ?? departMin, v.legs, v.stops.map((s) => stopById[s.stopId]?.unloadMin ?? DEFAULT_UNLOAD_MIN), v.stops.map((s) => stopById[s.stopId]?.timeWindow), sched[v.id]?.spot);
      n += t.late.filter((x) => x > 0).length;
    }
    return n;
  }, [routed, departOf, departMin, stopById, sched]);

  // 희망 시간을 못 맞추는 노선마다 고치는 법 (결과 위 알림 줄). 고쳐지면 저절로 사라진다 (_lib/late-fix.ts)
  const fixes = useMemo(() => {
    if (!routed) return [];
    const legMin = roadM
      ? (a: Parameters<typeof roadM>[0], b: Parameters<typeof roadM>[0]) => Math.round(roadMinutes(roadM(a, b)))
      : (a: Parameters<typeof estimateLeg>[0], b: Parameters<typeof estimateLeg>[0]) => Math.round(estimateLeg(a, b).durationMin * DRIVE_MARGIN);
    return lateFixes(routed, { byId: stopById, startOf: (v) => departOf[v.id] ?? departMin, legMin, restOf: (v) => sched[v.id] });
  }, [routed, departOf, departMin, stopById, roadM, sched]);

  const reloadLinks = async (date = deliveryDate) => {
    const r = await loadOffice(date).catch(() => null);
    if (!r?.ok) return;
    setOffice({ links: r.state.links, company: r.state.company, today: r.state.today });
    setLinks(r.state.links.map(({ token, tripId, truckId, stopKey, departedAt }) => ({ token, tripId, truckId, stopKey, departed: departedAt != null })));
  };
  const hasRoutes = !!routed?.length;
  useEffect(() => {
    if (!hasRoutes) return;
    let alive = true;
    loadOffice(deliveryDate)
      .then((r) => {
        if (!alive || !r.ok) return;
        setOffice({ links: r.state.links, company: r.state.company, today: r.state.today });
        setLinks(r.state.links.map(({ token, tripId, truckId, stopKey, departedAt }) => ({ token, tripId, truckId, stopKey, departed: departedAt != null })));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [deliveryDate, hasRoutes]);
  const progress = routed ? progressOf(routed, links, stopById) : null;
  // 기사님께 보낸 운행: 배차 결과에서 보이기만 하고 못 고친다 (잠금). 바뀌어서 다시 보내야 하는 운행은 고칠 수 있다
  const sentIds = useMemo(
    () => new Set((routed ?? []).filter((v) => v.locked && sendStateOf(v, links, stopById).state === "sent").map((v) => v.id)),
    [routed, links, stopById],
  );
  // 보낸 운행에 있는 곳 (납품 일정의 배차 목록에서 빼기 · 날짜 바꾸기를 막음)
  const sentStopIds = useMemo(() => new Set((routed ?? []).filter((v) => sentIds.has(v.id)).flatMap((v) => v.stops.map((s) => s.stopId))), [routed, sentIds]);

  // 보낸 운행 수 (잠금 안내). 날짜별 값은 위 linkDates, 아래 효과가 DB 에서 읽음
  const sentCount = routed ? sentIds.size : (linkDates.find((x) => x.date === deliveryDate)?.sent ?? 0);
  // 기사님께 보낸 운행에 있는 곳 (배차 결과가 없으면 확정 운행으로 어림)
  const sentOf = (s: Stop) => (routed ? sentStopIds.has(s.id) : sentCount > 0 && !!lockOfStop(dayLocks, s));
  // 이 날 목록이 모두 보낸 곳이면 배차 계획으로 갈 것이 없다 (새 곳을 넣으면 다시 열림)
  const allSent = chosen.length > 0 && datedIssueStops.length === 0 && chosen.every(sentOf);
  useEffect(() => {
    if (sending) return;
    let alive = true;
    loadLinkDates()
      .then((r) => alive && r.ok && setLinkDates(r.dates))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [sending, deliveryDate]);

  // 날짜 달력 색: 확정 운행이 있거나 링크를 보낸 날 = 확정된 배차, 다 끝남 = 배송 완료, 지난 날짜인데 안 끝남 = 빨강
  const calMarks: Record<string, DayMark> = {};
  for (const d of Object.keys(locks)) if (locks[d]?.length) calMarks[d] = d < today ? "late" : "locked";
  for (const x of linkDates) calMarks[x.date] = x.ended ? "ended" : x.date < today ? "late" : "locked";

  /** [남은 노선 확정하기]: 확정 안 한 노선을 모두 확정 */
  function lockAll() {
    if (!routed) return;
    requestLock(routed.filter((v) => !v.locked && v.truckId && v.tripNo != null).map((v) => v.id));
  }

  /** [확정 목록] 카톡용 링크 복사: 링크가 없거나 노선이 바뀌었으면 링크를 만들고(발송은 안 함) 토큰을 돌려준다 */
  async function linkFor(v: RoutedVehicle): Promise<string | null> {
    if (flaggedInRoute.some((x) => x.tripId === v.id)) {
      window.alert("일정이 바뀐 곳이 있어 링크를 만들 수 없습니다. 배차 결과에서 [운행에서 빼기] 또는 [그대로 두기]를 먼저 누르세요.");
      return null;
    }
    const { state, link } = sendStateOf(v, links, stopById);
    if (state === "sent" && link) return link.token;
    if (state === "changed" && link?.departed) {
      window.alert("기사님이 이미 출발한 운행이라 링크를 바꾸지 않습니다. 관리자 모드에서 바뀐 곳만 [빼기] 하세요.");
      return link.token;
    }
    if (!v.truckId || !drivers.some((d) => d.id === v.truckId)) {
      window.alert("기사 관리에 없는 기사입니다. 배차 결과에서 기사를 바꾸세요.");
      return null;
    }
    setSending(true);
    try {
      const r = await makeDriverLink(linkInput(v, stopById, deliveryDate, departOf[v.id] ?? departMin, v.truckId, lateOkOf, sched[v.id]?.spot ?? null, depotLoads[v.id], depotItems[v.id]), state === "changed", mode);
      if (!r.ok) {
        setError(`링크를 만들지 못했습니다: ${r.error}`);
        return null;
      }
      return r.token;
    } catch (e) {
      setError(`링크를 만들지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    } finally {
      await reloadLinks();
      setSending(false);
    }
  }

  /**
   * 고정 출발 시각에 못 나가는 기사: 늦는 운행부터 출발 시각을 다시 계산해 새 값으로 고정하고,
   * 그 운행을 이미 보냈으면 링크도 바꾼다 (같은 하루 링크라 카톡은 다시 안 보냄, 출발한 운행은 그대로)
   */
  async function repin(truckId: string) {
    if (!routed) return;
    const firstLate = Math.min(...pinLate.filter((x) => x.v.truckId === truckId).map((x) => x.v.tripNo ?? Infinity));
    const byId = Object.fromEntries(routed.map((v) => [v.id, v]));
    const free = daySchedule(routed, departMin, reloadMin, rest, tlOfRouted(byId), (id) => {
      const v = byId[id];
      if (!v.locked || (v.truckId === truckId && (v.tripNo ?? 0) >= firstLate)) return undefined;
      return pinFrom(dayLocks, v.truckId, v.tripNo);
    });
    const mine = routed.filter((v) => v.truckId === truckId && v.locked && (v.tripNo ?? 0) >= firstLate);
    updateDayLocks(
      dayLocks.map((l) => {
        const v = l.truckId === truckId ? mine.find((x) => x.tripNo === l.tripNo) : undefined;
        return v ? { ...l, startMin: free[v.id].start } : l;
      }),
    );
    let moved = 0;
    setSending(true);
    try {
      for (const v of mine) {
        const { link } = sendStateOf(v, links, stopById);
        if (!link || link.departed) continue;
        const r = await makeDriverLink(linkInput(v, stopById, deliveryDate, free[v.id].start, truckId, lateOkOf, free[v.id].spot, depotLoads[v.id], depotItems[v.id]), true, mode);
        if (!r.ok) {
          setError(`기사님 화면을 바꾸지 못했습니다: ${r.error}`);
          break;
        }
        moved++;
      }
    } catch (e) {
      setError(`기사님 화면을 바꾸지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      await reloadLinks();
      setSending(false);
    }
    const name = mine[0]?.driverName ?? "";
    setNotice(`${name}: 출발 시각 다시 계산 (${mine.map((v) => `${v.tripNo}번째 운행 ${fromMinutes(free[v.id].start)}`).join(", ")})${moved ? " · 기사님 화면도 바꿈, 카톡은 다시 안 보내도 됩니다" : ""}`);
  }

  /** 기사 하루 링크 (그날 노선을 차례로 보여 줌). 못 만들면 null */
  async function dayLinkFor(truckId: string): Promise<{ token: string; created: boolean } | null> {
    try {
      const r = await makeDayLink(deliveryDate, truckId);
      if (r.ok) return { token: r.token, created: r.created };
      setError(`링크를 만들지 못했습니다: ${r.error}`);
    } catch (e) {
      setError(`링크를 만들지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
    }
    return null;
  }

  // [확정 목록] 위 날짜 줄: 오늘부터 확정 노선이나 보낸 링크가 있는 날짜
  const confirmedDates = useMemo(() => {
    // [빼기]로 다 뺀 운행만 남은 날짜 · 보낼 것도 보낸 것도 없는 날짜는 넣지 않는다
    const set = new Set<string>(
      [...Object.keys(locks).filter((d) => locks[d].some(hasLive)), ...linkDates.filter((x) => x.sent + x.toSend > 0).map((x) => x.date)].filter((d) => d >= today),
    );
    return [...set].sort().map((d) => {
      const ln = linkDates.find((x) => x.date === d);
      // 끝: 보낸 운행이 다 끝났고(기사님 마지막 버튼 · 사무실 [배송 끝]) 안 보낸 운행이 없음
      const done = !!ln && ln.sent > 0 && ln.toSend === 0 && ln.done >= ln.sent;
      return { date: d, trips: (locks[d] ?? []).filter(hasLive).length, sent: ln?.sent ?? 0, total: ln ? ln.sent + ln.toSend : 0, done };
    });
  }, [locks, linkDates, today]);
  /** [확정 목록]에서 다른 날짜 보기 */
  function openSendDate(d: string) {
    if (d === deliveryDate) return;
    pickedDone.current.add(d);
    goSendDate(d);
  }
  function goSendDate(d: string) {
    askedSend.current = true;
    setDeliveryDate(d);
    resetResult();
  }
  // 배송이 다 끝난 날짜로 [확정 목록]을 열면 다음 날짜를 먼저 보여 준다 (끝난 날짜를 직접 누르면 그대로)
  const pickedDone = useRef(new Set<string>());
  useEffect(() => {
    if (tab !== "send" || pickedDone.current.has(deliveryDate)) return;
    if (!confirmedDates.find((x) => x.date === deliveryDate)?.done) return;
    const next = confirmedDates.find((x) => x.date > deliveryDate && !x.done);
    if (next) goSendDate(next.date);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- goSendDate 는 날짜만 바꾼다
  }, [tab, deliveryDate, confirmedDates]);
  /** [배송 끝]: 기사님이 마지막 버튼을 안 눌렀을 때 사무실에서 남은 곳을 모두 완료로 */
  async function finishTrip(token: string, label: string) {
    if (!window.confirm(`${label}을(를) 배송 끝으로 처리할까요?

· 아직 안 누른 곳은 모두 '완료'로 기록됩니다 (못 내린 곳이 있으면 관리자 모드에서 먼저 [못 내림]).
· 고객 완료 문자는 보내지 않습니다.`)) return;
    pickedDone.current.add(deliveryDate); // 끝내고 바로 다음 날짜로 넘어가지 않게
    setSending(true);
    try {
      const r = await officeFinishAll(token);
      if (!r.ok) return setError(`배송 끝으로 처리하지 못했습니다: ${r.error}`);
      await reloadLinks();
      setNotice(`${label}: 배송 끝으로 처리함`);
    } finally {
      setSending(false);
    }
  }
  /** [확정 취소]: 확정과 보낸 링크를 취소한다 (출발한 노선은 남김). 배송일(납품요청일)은 그대로 */
  async function cancelSend(truckId: string | null, label: string, fromTrip?: number) {
    // 운행 하나: 같은 기사의 뒤 운행도 같이 풀린다 (확정은 앞에서부터)
    const after = fromTrip != null && truckId ? dayLocks.filter((l) => l.truckId === truckId && l.tripNo > fromTrip).map((l) => `${l.tripNo}번째 운행`) : [];
    const ok = window.confirm(
      `${label} 확정을 취소할까요?${after.length ? `
같은 기사님의 뒤 운행(${after.join(", ")})도 같이 취소됩니다.` : ""}

· 보낸 링크는 꺼지고, 기사님이 열면 '취소된 운행'이 보입니다.
· 기사님이 이미 출발한 운행은 그대로 둡니다 (관리자 모드에서 처리).
· 납품요청일(배송일)은 그대로라, 날짜 목록에서 이 날짜를 다시 짤 수 있습니다.`,
    );
    if (!ok) return;
    await doCancel(truckId, fromTrip);
  }
  /** 확정 · 보낸 링크 취소 (묻지 않음). 출발한 운행은 남긴다. 성공하면 true */
  async function doCancel(truckId: string | null, fromTrip?: number): Promise<boolean> {
    setSending(true);
    try {
      const r = await cancelConfirmed(deliveryDate, truckId, mode, fromTrip);
      if (!r.ok) {
        setError(`확정을 취소하지 못했습니다: ${r.error}`);
        return false;
      }
      const s = await loadDeliveryStore().catch(() => null);
      if (s?.ok) {
        setLocks(s.store.locks);
        if (synced.current) synced.current = { ...synced.current, locks: s.store.locks };
      }
      await reloadLinks();
      resetResult();
      autoResult.current = "";
      askedSend.current = true;
      if (r.kept.length) window.alert(`이미 출발한 운행은 그대로 뒀습니다: ${r.kept.join(", ")}
관리자 모드에서 처리하세요.`);
      return true;
    } finally {
      setSending(false);
    }
  }
  /** [+ 넣기] 창 · [확정 풀고 다시 배차]: 넣고, 그날 확정 · 링크를 다 풀고, 배차 계획으로 */
  async function addAndReplan(list: Stop[]) {
    setAddAsk(null);
    setDateFor(list, deliveryDate);
    if (await doCancel(null)) {
      setNotice(`${dayLabel(deliveryDate)} 확정을 풀었어요. 넣은 곳까지 합쳐 다시 짠 뒤 확정하고 링크를 다시 보내세요.`);
      setTab("plan");
    }
  }

  // 출고지시서: 기사 순 → 1번째 운행, 2번째 운행 … (운행마다 한 쪽)
  function releaseHtml(vehicles: RoutedVehicle[], mail = false) {
    const order = (v: RoutedVehicle) => {
      const i = drivers.findIndex((d) => d.id === v.truckId);
      return i < 0 ? drivers.length : i;
    };
    const sorted = [...vehicles].sort((a, b) => order(a) - order(b) || (a.driverName ?? "").localeCompare(b.driverName ?? "") || (a.tripNo ?? 0) - (b.tripNo ?? 0));
    return releaseOrderHtml({ deliveryDate, weekday, departOf, spotOf: (id) => sched[id]?.spot ?? null, vehicles: sorted, stopById, vehicleNoOf: (truckId) => drivers.find((d) => d.id === truckId)?.vehicleNo, depotNoteOf, mail });
  }
  function printReleaseOrders(vehicles: RoutedVehicle[]) {
    const w = window.open("", "_blank");
    if (!w) {
      setError("팝업이 차단됐습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
      return;
    }
    w.document.write(releaseHtml(vehicles));
    w.document.close();
  }
  // [출고지시서 보내기] 창에 띄울 운행 (null 이면 닫힘)
  const [releaseFor, setReleaseFor] = useState<RoutedVehicle[] | null>(null);
  const closeRelease = useCallback(() => setReleaseFor(null), []);

  watchRef.current = { stops, routed, date: deliveryDate, locks };
  // 배차 결과에 남은 '일정 바뀜' 표시 (stopId → 무엇이 바뀌었나)
  const flaggedInRoute = useMemo(() => {
    const out: { stopId: string; apt: string; what: string; tripId: string }[] = [];
    for (const v of routed ?? []) for (const x of v.stops) if (flags[x.stopId]) out.push({ stopId: x.stopId, apt: stopById[x.stopId]?.apartment ?? "", what: flags[x.stopId], tripId: v.id });
    return out;
  }, [routed, flags, stopById]);
  const dropFlags = (ids: string[]) =>
    setFlags((f) => {
      const next = { ...f };
      for (const id of ids) delete next[id];
      return next;
    });
  // [노선에서 빼기]: 날짜가 바뀐 곳을 이 날 배차에서 빼고(새 날짜는 그대로), 남은 곳으로 다시 짠다. 확정 노선이면 그 노선 확정을 푼다.
  async function pullOut(stopIds: string[]) {
    if (!routed || editing || !stopIds.length) return;
    let lockList = dayLocks;
    for (const id of stopIds) {
      const s = stopById[id];
      const lock = s ? lockOfStop(lockList, s) : null;
      if (lock) lockList = unlockTrip(lockList, lock.truckId, lock.tripNo);
    }
    if (lockList !== dayLocks) updateDayLocks(lockList);
    const out = new Set(stopIds);
    await runDispatch(readyStops.filter((x) => !out.has(x.id) && confirmedDateOf(x, dates) === deliveryDate), lockList);
    dropFlags(stopIds);
    setPopup((p) => (p ? { ...p, rows: p.rows.map((r) => (out.has(r.stopId) && r.inRoute ? { ...r, done: "운행에서 뺌" } : r)) } : p));
    setNotice(`${stopIds.map((id) => stopById[id]?.apartment).join(", ")}: 운행에서 뺌 · 남은 곳으로 운행 다시 짬`);
  }
  // 다른 날짜의 확정 노선에 있던 곳: 그 노선 확정만 푼다 (그 날 화면에서 다시 짠다)
  function unlockOther(r: Affected) {
    if (!r.inLock) return;
    const { date, truckId, tripNo } = r.inLock;
    setLocks((prev) => {
      const next = { ...prev, [date]: unlockTrip(prev[date] ?? [], truckId, tripNo) };
      if (!next[date].length) delete next[date];
      return next;
    });
    setPopup((p) => (p ? { ...p, rows: p.rows.map((x) => (x.quoteNo === r.quoteNo ? { ...x, done: `확정 풂 · ${md(date)} 배차에서 다시 짜세요` } : x)) } : p));
  }
  function keepFlag(stopId: string) {
    const apt = stopById[stopId]?.apartment ?? "";
    if (!window.confirm(`${apt}을(를) 바뀐 일정과 상관없이 이 운행에 그대로 둘까요?`)) return;
    dropFlags([stopId]);
  }

  /** 엑셀 올리기 버튼 (위 칸 · 빈 화면 같이 씀) */
  const excelButton = (label: React.ReactNode, cls: string) => (
    <label className={`${cls} inline-flex cursor-pointer flex-col items-center ${!deliveryDate || busy || geocoding ? "pointer-events-none opacity-40" : ""}`}>
      {label}
      <input
        type="file"
        accept=".xlsx"
        className="hidden"
        disabled={!deliveryDate || !!busy || geocoding}
        onChange={(e) => {
          const f = e.target.files?.[0];
          setMoreOpen(false);
          if (f) onUpload(f);
          e.target.value = "";
        }}
      />
    </label>
  );

  /** 날짜 목록 칸 옆 표시: 작업 중 · 링크 복사 수 */
  const dateExtra = (d: string, onDark = false) => {
    // 다 확정한 날짜는 '확정'만 (저장된 배차 결과가 남아 있어도 '작업 중'을 같이 띄우지 않는다)
    const allLocked = dateTabs.find((x) => x.date === d)?.status === "done";
    const work = !allLocked && draftList.find((x) => x.date === d && x.hasResult);
    const ln = linkDates.find((x) => x.date === d);
    const total = ln ? ln.sent + ln.toSend : 0;
    return (
      <>
        {work && <span className={onDark ? "text-sub font-semibold text-white/80" : badge.info} title={`${formatDateTime(work.updatedAt)} 저장`}>작업 중</span>}
        {total > 0 && (
          <span className={onDark ? "text-sub font-semibold text-white/80" : ln!.toSend ? badge.differ : badge.ok}>
            링크 {ln!.sent}/{total}
          </span>
        )}
      </>
    );
  };

  // 날짜 메뉴 안의 작은 상태 글자
  const chipTone: Partial<Record<DateStatus, string>> = { past: "text-red-700", partial: "text-[#8a5a00]", done: "text-[#1e7a3c]" };
  // 그 날짜가 어디까지 했는지 한 단계만: 목록만 → 배차 계획 중 → 배차 결과 → 확정 n/m곳 → 링크 n/m
  const stageOf = (t: { date: string; count: number; locked: number }): { text: string; tone: string } => {
    const ln = linkDates.find((x) => x.date === t.date);
    const total = ln ? ln.sent + ln.toSend : 0;
    if (total > 0) return { text: `링크 보냄 ${ln!.sent}/${total}`, tone: ln!.toSend ? "text-[#8a5a00]" : "text-[#1e7a3c]" };
    if (t.locked > 0) return { text: `확정 ${t.locked}/${t.count}곳`, tone: "text-[#8a5a00]" };
    const work = draftList.find((x) => x.date === t.date);
    if (work?.hasResult) return { text: "배차 결과까지", tone: "text-brand-navy" };
    if (work) return { text: "배차 계획 중", tone: "text-brand-navy" };
    return { text: "목록만", tone: "text-muted" };
  };

  const tabs: { id: Tab; label: string; count: string; cls: string }[] = [
    { id: "list", label: "납품 일정", count: listLoading || !sheet ? "-" : `${chosen.length + datedPending.length}곳`, cls: chosen.length ? badge.info : badge.neutral },
    // 배차 목록에 넣었지만 주소 등을 고쳐야 하는 곳
    { id: "issues", label: "주소 확인 필요", count: listLoading || !sheet ? "-" : `${datedIssueStops.length}곳`, cls: !listLoading && datedIssueStops.length ? badge.issue : badge.neutral },
    { id: "plan", label: "배차 계획", count: chosen.length ? formatKg(chosenKg) : "-", cls: badge.neutral },
    {
      id: "result",
      label: "배차 결과",
      count: flaggedInRoute.length ? `확인 ${flaggedInRoute.length}` : routed ? `기사 ${truckCount}명` : "-",
      cls: flaggedInRoute.length ? badge.blocked : routed ? badge.ok : badge.neutral,
    },
    {
      id: "send",
      label: "확정 목록",
      count: progress && progress.locked ? `보냄 ${routed!.filter((v) => v.locked && sendStateOf(v, links, stopById).state === "sent").length}/${progress.locked}` : "-",
      cls: progress && progress.locked ? badge.info : badge.neutral,
    },
  ];

  // 제목 줄 버튼: 날짜 칸과 같은 높이
  const segBtn = "cursor-pointer px-3.5 text-body font-semibold text-brand-navy hover:bg-brand-sky-pale disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div className="flex flex-col gap-4">
      {releaseFor && (
        <ReleaseDialog
          trips={releaseFor.length}
          realSend={realSend}
          mailFrom={mailFrom}
          onClose={closeRelease}
          onPrint={() => printReleaseOrders(releaseFor)}
          onMail={(to) => mailReleaseOrder(to, `[출고지시서] ${deliveryDate} (${weekday}) · 운행 ${releaseFor.length}개`, releaseHtml(releaseFor, true))}
        />
      )}
      {moved && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-body text-white shadow-lg" role="status">
          <span>
            ✓ <b>{moved.stop.apartment}</b> → {dayLabel(moved.to)} 목록으로 보냄
          </span>
          <button
            type="button"
            className="cursor-pointer rounded-md border border-white/40 px-2.5 py-1 font-semibold hover:bg-white/10"
            onClick={() => {
              setDateFor([moved.stop], moved.from);
              setMoved(null);
              setFlashDate(null);
            }}
          >
            되돌리기
          </button>
        </div>
      )}
      {changesOpen && changes.length > 0 && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} role="dialog" aria-modal="true" aria-label="이력관리에서 바뀐 내용">
          <div className={`flex max-h-[85vh] w-full max-w-[640px] flex-col ${DIALOG_PANEL} ${DIALOG_PAD}`}>
            <h2 className={`mb-1 ${DIALOG_TITLE} text-ink`}>
              이력관리 알림 {changes.length}건
              <span className="ml-2 text-body font-semibold text-muted">
                {[
                  changes.filter((c) => c.kind === "ordered").length ? `새로 추가 ${changes.filter((c) => c.kind === "ordered").length}` : "",
                  changes.filter((c) => c.kind !== "ordered").length ? `바뀜 ${changes.filter((c) => c.kind !== "ordered").length}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </h2>
            <p className="mb-3 text-sub text-muted">바뀐 값은 [이력관리에서 다시 불러오기]를 눌러야 배차 목록에 들어갑니다.</p>
            {/* 창 크기를 넘으면 목록만 스크롤 (제목·버튼은 그대로 보임) */}
            <ul className="flex max-h-[60vh] min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1 text-body">
              {[...byQuote(changes)].map(([q, list]) => {
                const st = stops.find((x) => x.orders.some((o) => o.quoteNo === q));
                let where: string | null = null;
                for (const v of routed ?? []) {
                  const i = st ? v.stops.findIndex((x) => x.stopId === st.id) : -1;
                  if (i >= 0) where = `${v.driverName ?? tripLabel(v.id)} ${v.tripNo ?? 1}번째 운행의 ${i + 1}번째 곳`;
                }
                const pull = list.some(mustPull);
                return (
                  <li key={q} className={`rounded-lg border px-3 py-2 ${where ? "border-red-200 bg-red-50" : "border-line"}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="text-ink">{list[0].apartment_name || st?.apartment || q}</b>
                      <span className={pull ? badge.blocked : list[0].kind === "ordered" ? badge.ok : badge.info}>{kindLabel(list[0])}</span>
                      <span className="text-sub text-muted">{where ? `이미 배차됨 · ${where}` : st ? "배차 화면에 있음" : list[0].kind === "ordered" ? "다시 불러오면 대기 목록에 들어옴" : "배차 화면에 없음"}</span>
                      <span className="ml-auto flex gap-1">
                        {where && st && pull && (
                          <button
                            type="button"
                            className={btn.small}
                            disabled={editing}
                            onClick={() => {
                              const next = withStopDate(dates, [st], null);
                              setDates(next);
                              void pullOut([st.id]);
                            }}
                          >
                            운행에서 빼기
                          </button>
                        )}
                        <button type="button" className={btn.small} disabled={changesBusy} onClick={() => void ackChanges(list.map((c) => c.id))}>
                          확인
                        </button>
                      </span>
                    </div>
                    {list.map((c) => (
                      <div key={c.id} className="mt-0.5 text-body text-ink">
                        <span className="text-faint tabular-nums">{formatDateTime(c.created_at)}</span> {changeText(c)}
                      </div>
                    ))}
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {changes.some((c) => !mustPull(c)) && (
                <button type="button" className={btn.secondary} disabled={loading} onClick={() => void onHistory()}>
                  이력관리에서 다시 불러오기
                </button>
              )}
              <button type="button" className={btn.secondary} onClick={() => setChangesOpen(false)}>
                나중에
              </button>
              <button type="button" className={btn.primary} disabled={changesBusy} onClick={() => void ackChanges(changes.map((c) => c.id))}>
                모두 확인
              </button>
            </div>
          </div>
        </div>
      )}
      {!changesOpen && changes.length > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2 text-body text-amber-900">
          <span>이력관리 알림 {changes.length}건이 아직 확인 전입니다.</span>
          <button type="button" className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700" onClick={() => setChangesOpen(true)}>
            보기
          </button>
        </div>
      )}
      {addAsk && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} role="dialog" aria-modal="true" aria-label="확정된 날에 넣기" onClick={() => setAddAsk(null)}>
          <div className={`w-full max-w-[540px] ${DIALOG_PANEL} ${DIALOG_PAD}`} onClick={(e) => e.stopPropagation()}>
            <h2 className={`${DIALOG_TITLE} text-ink`}>{dayLabel(deliveryDate)}은 이미 확정됐어요</h2>
            <p className="mt-1 text-body text-muted">
              <b className="text-ink">{addAsk.map((s) => s.apartment).join(", ")}</b>을(를) 어떻게 넣을까요?
            </p>
            {(() => {
              const departed = links.filter((l) => l.departed).length;
              const card =
                "flex flex-col items-start gap-1.5 rounded-xl border-2 p-4 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-45";
              return (
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    className={`${card} border-brand-navy bg-[#f4f6fc] hover:bg-[#e9edf8]`}
                    onClick={() => {
                      setDateFor(addAsk, deliveryDate);
                      setAddAsk(null);
                    }}
                  >
                                        <span className="text-body font-bold text-brand-navy">새 운행으로 따로</span>
                    <span className="text-sub leading-snug text-muted">보낸 운행은 그대로 두고 이 곳만 새로 짜요</span>
                    <span className="mt-auto pt-1 text-sub font-semibold text-[#1e7a3c]">추천</span>
                  </button>
                  <button type="button" className={`${card} border-line bg-white hover:border-brand-navy`} disabled={departed > 0 || sending} onClick={() => void addAndReplan(addAsk)}>
                                        <span className="text-body font-bold text-ink">확정 풀고 다시 짜기</span>
                    <span className="text-sub leading-snug text-muted">넣은 곳까지 합쳐 처음부터 다시 짜요</span>
                    <span className="mt-auto pt-1 text-sub font-semibold text-red-700">
                      {departed > 0 ? `출발한 운행이 ${departed}개 있어 못 해요` : "기사님께 보낸 일정이 취소돼요"}
                    </span>
                  </button>
                </div>
              );
            })()}
            <div className="mt-4 flex justify-end">
              <button type="button" className="cursor-pointer rounded-md px-3 py-1.5 text-body font-semibold text-muted hover:bg-canvas hover:text-ink" onClick={() => setAddAsk(null)}>
                취소
              </button>
            </div>
          </div>
        </div>
      )}
      {popup && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} role="dialog" aria-modal="true" aria-label="이미 배차된 건이 바뀜">
          <div className={`w-full max-w-[560px] ${DIALOG_PANEL} ${DIALOG_PAD}`}>
            <h2 className={`mb-3 ${DIALOG_TITLE} text-red-700`}>이미 배차된 건이 바뀌었습니다</h2>
            <ul className="flex flex-col gap-2 text-body">
              {popup.rows.map((r) => (
                <li key={r.quoteNo} className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${r.dateMoved && !r.done ? "border-red-200 bg-red-50" : "border-line"}`}>
                  <div className="min-w-0 flex-1">
                    <b className="text-ink">{r.apt}</b> <span className="text-muted">· {r.inRoute?.label ?? r.inLock?.label}</span>
                    <div className="text-body text-ink">{r.what}</div>
                  </div>
                  {r.done ? (
                    <span className={badge.ok}>{r.done}</span>
                  ) : r.dateMoved && r.inRoute ? (
                    <button type="button" className={btn.primary} disabled={editing} onClick={() => void pullOut([r.stopId])}>
                      운행에서 빼기
                    </button>
                  ) : r.dateMoved && r.inLock ? (
                    <button type="button" className={btn.primary} onClick={() => unlockOther(r)}>
                      확정 풀기
                    </button>
                  ) : (
                    <span className={badge.neutral}>운행은 그대로</span>
                  )}
                </li>
              ))}
              {popup.links.map((l) => (
                <li key={`${l.tripId}-${l.quoteNo}`} className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                  <b className="text-ink">{l.apt}</b> <span className="text-muted">· 기사 링크 보냄 ({md(l.date)} {l.driver})</span>
                  <div className="text-body text-ink">기사님 화면은 저절로 바뀌지 않습니다. 배차 결과 위 진행 줄에서 [바뀐 운행 다시 보내기]를 누르세요.</div>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              {popup.rows.filter((r) => r.dateMoved && r.inRoute && !r.done).length > 1 && (
                <button type="button" className={btn.primary} disabled={editing} onClick={() => void pullOut(popup.rows.filter((r) => r.dateMoved && r.inRoute && !r.done).map((r) => r.stopId))}>
                  모두 운행에서 빼기
                </button>
              )}
              <button
                type="button"
                className={btn.secondary}
                onClick={() => {
                  setPopup(null);
                  if (popup.rows.some((r) => r.dateMoved && r.inRoute && !r.done)) setTab("result");
                }}
              >
                {popup.rows.some((r) => r.dateMoved && r.inRoute && !r.done) ? "나중에 처리 (빨간 표시로 남김)" : "확인"}
              </button>
            </div>
          </div>
        </div>
      )}
      {lateAsk &&
        (() => {
          const list = lateOf(lateAsk.ids);
          const reason = lateAsk.reason === "기타" ? lateAsk.other.trim() : lateAsk.reason;
          return (
            <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} role="dialog" aria-modal="true" aria-label="약속 확인">
              <div className={`w-full max-w-[560px] ${DIALOG_PANEL} ${DIALOG_PAD}`}>
                <h3 className={`${DIALOG_TITLE} text-ink`}>{list.length ? `약속을 못 지키는 곳이 ${list.length}곳 있어요` : "이제 약속을 다 지킵니다"}</h3>
                {list.length > 0 ? (
                  <>
                    <p className="mt-1 text-sub text-muted">아파트와 통화해 시간을 바꿨으면 약속 시간을 고치세요. 고치면 바로 다시 계산합니다.</p>
                    <ul className="mt-3 flex flex-col divide-y divide-line-soft rounded-lg border border-line">
                      {list.map((x) => (
                        <li key={x.stopId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-body">
                          <span className="min-w-0 flex-1">
                            <b className="text-ink">{x.apt}</b> <span className="text-sub text-muted">{x.driver}</span>
                            <div className="text-body">
                              약속 {x.promise} → <b className="text-red-700">도착 예정 {fromMinutes(x.arrive)}</b>
                            </div>
                          </span>
                          <TimeWindowPicker
                            name={x.apt}
                            value={stopById[x.stopId]?.timeWindow ?? null}
                            source={stopById[x.stopId]?.windowSource ?? null}
                            sheetValue={stopById[x.stopId]?.sheetWindow ?? null}
                            onChange={(w) => setWindowInResult(x.stopId, w)}
                            freeLabel="약속 시간 바꾸기"
                          />
                        </li>
                      ))}
                    </ul>
                    {lateAsk.reason !== null && (
                      <fieldset className="mt-3 rounded-lg border border-line px-3 py-2 text-body">
                        <legend className="px-1 text-body font-bold text-ink">이대로 보내는 이유</legend>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                          {[...LATE_REASONS, "기타"].map((r) => (
                            <label key={r} className="flex cursor-pointer items-center gap-1.5">
                              <input type="radio" name="late-reason" className="accent-brand-navy" checked={lateAsk.reason === r} onChange={() => setLateAsk({ ...lateAsk, reason: r })} />
                              {r}
                            </label>
                          ))}
                          {lateAsk.reason === "기타" && (
                            <input
                              className="min-w-[180px] flex-1 rounded-md border border-line px-2 py-1 text-body"
                              placeholder="이유 적기"
                              maxLength={60}
                              value={lateAsk.other}
                              onChange={(e) => setLateAsk({ ...lateAsk, other: e.target.value })}
                              autoFocus
                            />
                          )}
                        </div>
                      </fieldset>
                    )}
                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      <button type="button" className={btn.secondary} onClick={() => setLateAsk(null)}>
                        운행 다시 짜기
                      </button>
                      {lateAsk.reason === null ? (
                        <button type="button" className={btn.secondary} onClick={() => setLateAsk({ ...lateAsk, reason: "" })}>
                          이대로 확정
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={btn.primary}
                          disabled={!reason}
                          onClick={() => doLock(lateAsk.ids, Object.fromEntries(list.map((x) => [x.stopId, reason!])))}
                        >
                          이 이유로 확정
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="mt-4 flex justify-end gap-2">
                    <button type="button" className={btn.secondary} onClick={() => setLateAsk(null)}>
                      닫기
                    </button>
                    <button type="button" className={btn.primary} onClick={() => doLock(lateAsk.ids, {})}>
                      확정
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      {excelAsk && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center ${DIALOG_OVERLAY} p-4`} role="dialog" aria-modal="true" aria-label="엑셀 쓰는 방법">
          <div className={`w-full max-w-[440px] ${DIALOG_PANEL} ${DIALOG_PAD}`}>
            <h3 className={`${DIALOG_TITLE} text-ink`}>엑셀을 어떻게 쓸까요?</h3>
            <p className="mt-1 text-sub text-muted">{excelAsk.name}</p>
            <ul className="mt-3 flex flex-col gap-1.5 text-body text-ink">
              <li>
                <b>이력관리와 합치기</b>: 같은 견적번호는 이력관리 내용을 쓰고, 이력관리에 없는 것만 엑셀에서 더합니다.
              </li>
              <li>
                <b>엑셀만 보기</b>: 이력관리 목록 대신 엑셀 목록으로 바꿉니다.
              </li>
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={btn.small} onClick={() => setExcelAsk(null)}>
                취소
              </button>
              <button type="button" className={btn.secondary} onClick={() => void uploadExcel(excelAsk, false)}>
                엑셀만 보기
              </button>
              <button type="button" className={btn.primary} onClick={() => void uploadExcel(excelAsk, true)}>
                이력관리와 합치기
              </button>
            </div>
          </div>
        </div>
      )}
      {(dbState === "off" || dbError) && !modeMoved && (
        <div className={`flex items-center gap-3 ${NOTICE_BOX} font-semibold`} title={dbError ?? undefined}>
          {dbState === "off" ? "DB 연결 안 됨 · 지금 고친 것은 저장 안 됨 (다시 연결되면 자동으로 저장)" : "저장 안 됨 · 5초마다 다시 시도 중"}
          <span className="font-normal">새로고침하거나 창을 닫으면 저장 안 된 것은 사라집니다.</span>
        </div>
      )}
      {modeMoved && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2 text-body text-amber-900">
          <span>다른 곳에서 샘플 모드를 {modeMoved === "sample" ? "켰습니다" : "껐습니다"}. 새로고침해야 맞는 화면이 나옵니다.</span>
          <button type="button" className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700" onClick={() => window.location.reload()}>
            새로고침
          </button>
        </div>
      )}
      {!modeMoved && outside && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2 text-body text-amber-900">
          <span>다른 곳에서 납품 일정이 {outside.count}건 바뀌었습니다.</span>
          <button type="button" className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700" onClick={() => takeOutside()}>
            새로고침
          </button>
        </div>
      )}
      {/* 제목 줄: 배차 + 배차 날짜(기본 내일). 경고 줄들보다 위에 오게 order-first. 불러오기 버튼은 오른쪽 끝에 작게 */}
      <section className="order-first">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-2 text-title leading-tight font-extrabold tracking-[-0.035em] text-ink">배차</h1>
          {/* 날짜 '12/7 (월) ▾': 누르면 목록이 있는 날짜들 + [다른 날짜 고르기] (달력). 옆에 '다른 날짜 N' */}
          <span className="relative inline-flex items-center gap-2">
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-title leading-tight font-extrabold tracking-[-0.02em] text-brand-navy hover:bg-brand-sky-pale"
              aria-expanded={dateMenu}
              aria-label={`배차 날짜 ${dayLabel(deliveryDate)} · 바꾸기`}
              onClick={() => setDateMenu((o) => !o)}
            >
              {formatDateWeekday(deliveryDate)}
              <span aria-hidden className="text-body text-muted">▾</span>
            </button>
            {sheet && !loading && otherTabs.length > 0 && (
              <button
                type="button"
                className={`cursor-pointer rounded-md px-1.5 py-0.5 text-body font-semibold hover:bg-brand-sky-pale ${
                  otherTabs.some((d) => d.status === "past") ? "text-red-700" : "text-muted"
                } ${flashDate ? "animate-pulse bg-brand-sky-pale ring-2 ring-brand-sky" : ""}`}
                onClick={() => setDateMenu((o) => !o)}
                title={otherTabs.some((d) => d.status === "past") ? "지난 날짜에 남은 곳이 있습니다" : "목록이 있는 다른 날짜"}
              >
                다른 날짜 {otherTabs.length}
              </button>
            )}
            {dateMenu && (
              <>
                <span className="fixed inset-0 z-30" onClick={() => setDateMenu(false)} />
                <span className="absolute top-full left-0 z-40 mt-1 flex w-[336px] flex-col rounded-xl border border-line bg-white p-1.5 text-body shadow-[0_8px_24px_rgba(16,24,40,0.14)]">
                  {otherTabs.length > 0 && <span className="px-3 pt-1 pb-1.5 text-sub font-semibold text-muted">목록이 있는 다른 날짜</span>}
                  {otherTabs.map((d) => {
                    return (
                      <span key={d.date} className="group flex items-center rounded-lg hover:bg-brand-sky-pale">
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-3 py-2 text-left"
                          onClick={() => {
                            setDateMenu(false);
                            setDeliveryDate(d.date);
                            resetResult();
                          }}
                        >
                          <b className="font-bold text-ink">{dayLabel(d.date)}</b>
                          <span className="text-muted">· {d.count}곳</span>
                          {d.status === "past" && <span className={`text-sub font-semibold ${chipTone.past}`}>· 지난 날짜</span>}
                          <span className={`text-sub font-semibold ${stageOf(d).tone}`}>· {stageOf(d).text}</span>
                        </button>
                        <button
                          type="button"
                          className="mr-1.5 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-sub text-faint hover:bg-red-50 hover:text-red-700"
                          onClick={() => {
                            const q = d.status === "past" ? `${dayLabel(d.date)}에 남은 ${d.count}곳을 대기 목록으로 돌릴까요?` : `${dayLabel(d.date)} 목록 ${d.count}곳을 비우고 대기 목록으로 돌릴까요?`;
                            if (!window.confirm(q)) return;
                            if (!setDateFor(d.list, null)) return;
                            // 비운 날짜의 하던 작업도 지운다 (확정 노선은 위에서 같이 풀었다)
                            void clearDraft(d.date).then((r) => r.ok && setDraftList((list) => list.filter((x) => x.date !== d.date)));
                          }}
                          aria-label={`${dayLabel(d.date)} 목록 비우기`}
                          title="이 날짜 목록 비우기 (대기 목록으로)"
                        >
                          ✕
                        </button>
                      </span>
                    );
                  })}
                  {otherTabs.length > 0 && <span className="my-1 border-t border-line-soft" />}
                  <button
                    type="button"
                    className="cursor-pointer rounded-lg px-3 py-2 text-left font-semibold text-brand-navy hover:bg-brand-sky-pale"
                    aria-expanded={dateCal}
                    onClick={() => setDateCal((o) => !o)}
                  >
                    다른 날짜 고르기 {dateCal ? "▴" : "▾"}
                  </button>
                  {dateCal && (
                    <span className="block px-2 pt-1 pb-2">
                      <DayCalendar
                        today={today}
                        value={deliveryDate}
                        minDate={today}
                        marks={calMarks}
                        onPick={(d) => {
                          setDateMenu(false);
                          setDeliveryDate(d);
                          setError(null);
                          resetResult();
                        }}
                      />
                    </span>
                  )}
                </span>
              </>
            )}
          </span>
          {/* DB 불러오는 중일 때만 작게 (안 됨·저장 실패는 위쪽 빨간 줄) */}
          {dbState === "loading" && <span className={`order-last ${badge.neutral}`}>DB 불러오는 중</span>}
          {sheet && !loading && currentTab && statusBadge(currentTab) && (
            <span className={statusBadge(currentTab)!.cls}>{statusBadge(currentTab)!.text}</span>
          )}
          {sheet && !loading && dateExtra(deliveryDate)}
          {/* 불러오기 (배차 날짜 오른쪽): 이력관리 + 테스트용 샘플. 엑셀 올리기는 숨김 (EXCEL_UPLOAD) */}
          {/* 버튼 묶음 (오른쪽 끝): [이력관리 새로고침 | ⋯] 붙은 버튼 하나. 납품 일정 탭에서만 (아직 안 불러왔으면 어느 탭이든) */}
          {(tab === "list" || !sheet) && (
          <span className="ml-auto inline-flex h-9 items-stretch rounded-md border border-line bg-white">
          {sheet?.source === "excel" && excelFile ? (
            <span className="flex items-center gap-2 rounded-md bg-[#fff8e6] px-2.5 py-1 text-body font-semibold text-[#8a5a00]" title={excelFile.name}>
              엑셀 보는 중 · {excelFile.name}
              <button type="button" className={btn.small} disabled={!!busy || geocoding} onClick={() => void forgetExcel()}>
                엑셀 빼기
              </button>
            </span>
          ) : (
            <button type="button" className={`${segBtn} rounded-l-md last:rounded-r-md`} disabled={!deliveryDate || !!busy || geocoding} onClick={() => void onHistory()}>
              ↻ {!sheet ? "이력관리에서 불러오기" : "이력관리 새로고침"}
            </button>
          )}
          {/* [⋯]: 가끔 쓰는 것 (샘플 모드 · 처음부터 · 마지막 저장) */}
          {(EXCEL_UPLOAD || deliveryDate) && (
            <span className="relative flex border-l border-line">
              <button type="button" className={`${segBtn} rounded-r-md px-3 text-body leading-none`} aria-label="더 보기" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
                ⋯
              </button>
              {moreOpen && (
                <>
                  {/* 바깥을 누르면 닫힘 */}
                  <span className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} />
                  <span className="absolute top-full right-0 z-40 mt-1 flex w-[240px] flex-col rounded-xl border border-line bg-white p-1.5 text-body shadow-[0_8px_24px_rgba(16,24,40,0.14)]">
                    {EXCEL_UPLOAD && (
                      // 메뉴는 파일을 고른 뒤에 닫는다 (누르자마자 닫으면 파일 칸이 사라져 올라가지 않음)
                      excelButton("엑셀 올리기 (.xlsx)", "w-full rounded-lg px-3 py-2 !items-start text-left font-semibold text-ink hover:bg-brand-sky-pale")
                    )}
                    {/* 이 날짜에 지울 작업이 없어도 메뉴에는 늘 보인다 (없으면 흐리게) */}
                    {deliveryDate && (
                      <button
                        type="button"
                        className="cursor-pointer rounded-lg px-3 py-2 text-left font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                        disabled={!!busy || !(draftFor === deliveryDate && (draftWho || routed))}
                        onClick={() => {
                          setMoreOpen(false);
                          void restartDraft();
                        }}
                        title="확정 안 한 운행과 설정을 지우고 처음부터 (확정 운행은 그대로)"
                      >
                        ↺ 처음부터 (확정 안 한 운행 지우기)
                      </button>
                    )}
                    {draftFor === deliveryDate && draftWho && <span className="mt-1 border-t border-line-soft px-3 pt-2 pb-1 text-sub text-muted">{draftWho}</span>}
                  </span>
                </>
              )}
            </span>
          )}
          {excelElsewhere !== undefined && (
            <span className="flex items-center gap-2 rounded-md bg-[#fff8e6] px-2 py-1 text-body font-semibold text-[#8a5a00]">
              {excelElsewhere === null ? "다른 컴퓨터에서 샘플을 뺐습니다" : "다른 컴퓨터에서 샘플을 새로 불러왔습니다"}
              <button type="button" className={btn.small} disabled={!!busy || geocoding} onClick={() => void takeExcelElsewhere()}>
                맞추기
              </button>
            </span>
          )}
          </span>
          )}
          {/* 지금 자료 상태 (오른쪽 끝) */}
          {/* 합쳐 보기일 때만: 엑셀에서 더한 수 · 내용 다른 것 (이력관리/엑셀은 위 버튼이 이미 보여 줌) */}
          {sheet?.merge && (
            <span className="ml-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-body text-muted">
              <span title={`${sheet.fileName} · 같은 견적번호는 이력관리 내용을 씀 · 엑셀 ${sheet.merge.skipped}줄은 이미 있음`}>엑셀에서 더한 {sheet.merge.added}건</span>
              {sheet.merge && sheet.merge.diffs.length > 0 && (
                <>
                  <span className="text-faint">·</span>
                  <button type="button" className="cursor-pointer font-semibold text-[#8a5a00] underline underline-offset-2" onClick={() => setDiffOpen((o) => !o)}>
                    엑셀과 내용 다름 {sheet.merge.diffs.length}건 {diffOpen ? "▲" : "▼"}
                  </button>
                </>
              )}
            </span>
          )}
        </div>
        {busy && (
          <p className="mt-2 text-body font-semibold text-brand-navy">
            {busy} {elapsed}
          </p>
        )}
        {error && (
        <p className={`mt-2 ${NOTICE_ERROR}`}>
          <WarnIcon />
          <span>{error}</span>
        </p>
      )}
        {lockMissing.length > 0 && !routed && (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-body text-red-700">
            <b>확정한 운행에 들어 있던 곳이 지금 이 날짜 목록에 없어서 배차 결과를 자동으로 만들지 않았습니다.</b>
            <ul className="mt-1 mb-2 list-disc pl-5">
              {lockMissing.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <span className="flex flex-wrap items-center gap-2">
              그 곳을 다시 이 날짜로 넣으면 자동으로 만들어집니다.
              <button
                type="button"
                className={btn.small}
                disabled={!!busy}
                onClick={() => {
                  if (!window.confirm("없는 곳을 빼고 배차할까요? 그 곳이 들어 있던 운행은 확정이 풀립니다.")) return;
                  void runDispatch(chosen, dayLocks, true);
                }}
              >
                없는 곳 빼고 배차하기
              </button>
            </span>
          </div>
        )}
        {draftNote && (
          <p className="mt-2 flex items-center gap-2 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-3 py-1.5 text-body text-[#8a5a00]">
            {draftNote}
            <button type="button" className="ml-auto cursor-pointer" onClick={() => setDraftNote(null)} aria-label="안내 닫기">
              ✕
            </button>
          </p>
        )}
        {diffOpen && sheet?.merge && (
          <div className="mt-2 max-h-56 overflow-y-auto rounded-card border border-line text-body">
            <p className="border-b border-line bg-[#fff8e6] px-2 py-1.5 text-body text-[#8a5a00]">
              같은 견적은 이력관리 내용을 씁니다. 엑셀이 맞으면 이력관리에서 고친 뒤 [이력관리 새로고침]을 누르세요 (엑셀은 다시 합쳐집니다).
            </p>
            <table className="w-full border-collapse">
              <thead className="sticky top-0 bg-canvas text-left text-sub text-muted">
                <tr>
                  {["견적번호", "아파트", "칸", "이력관리 (씀)", "엑셀"].map((h) => (
                    <th key={h} className="px-2 py-1 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.merge.diffs.map((d, i) => (
                  <tr key={i} className="border-t border-line-soft">
                    <td className="px-2 py-1 tabular-nums">{d.quoteNo}</td>
                    <td className="px-2 py-1">{d.apartment}</td>
                    <td className="px-2 py-1 text-muted">{d.field}</td>
                    <td className="px-2 py-1 font-semibold text-ink">{d.history}</td>
                    <td className="px-2 py-1 text-[#8a5a00]">{d.excel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {sheet && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-body empty:hidden">
            {loading && (
              <span className="flex items-center gap-2 font-semibold text-brand-navy">
                목록 불러오는 중… {geo?.done ?? 0}/{geo?.total ?? "-"} · {elapsed}
                <span className="h-1.5 w-40 overflow-hidden rounded-full bg-line">
                  <span className="block h-full bg-brand-sky transition-all" style={{ width: `${geo?.total ? (geo.done / geo.total) * 100 : 0}%` }} />
                </span>
              </span>
            )}
            {!loading && urgentWaiting > 0 && <span className={badge.blocked}>긴급 {urgentWaiting}곳 (발주 후 {URGENT_DAYS}일 지남)</span>}
            {sheet.hasOrderedMarks && (
              <label className="flex items-center gap-1.5 text-muted">
                <input type="checkbox" className="size-4 accent-brand-navy" checked={useOrdered} onChange={(e) => setOrderedOnly(e.target.checked)} />
                발주된 건만
              </label>
            )}
            {sheet.dateColumn && sheet.autoToday + sheet.autoOther > 0 && (
              <span className={badge.ok} title={`엑셀 '${sheet.dateColumn}' 칸`}>
                {sheet.dateColumn} {sheet.autoToday + sheet.autoOther}곳 배차 목록에 넣음
              </span>
            )}
            {sheet.missingColumns.length > 0 && <span className="text-red-700">못 찾은 칸: {sheet.missingColumns.join(", ")}</span>}
            {geo?.apiError && <span className="text-red-700">{geo.apiError}</span>}
          </div>
        )}
      </section>
      {banner}

      {(
        <>
          {/* 탭: 자료를 불러오기 전에도 늘 보인다 */}
          <div role="tablist" aria-label="배차 단계" className={TAB_LIST}>
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => (t.id === "plan" ? openPlan() : setTab(t.id))}
                className={tabClass(tab === t.id)}
              >
                {t.label}
                {/* 0 이나 '-' 는 숫자를 안 보인다 */}
                {t.count !== "-" && t.count !== "0곳" && <span className={t.cls}>{t.count}</span>}
              </button>
            ))}
          </div>

          {/* 확정할 때 고정한 출발 시각에 못 나가는 운행 (앞 운행이 늦게 옴): 기사마다 한 줄 */}
          {pinLate.length > 0 && (
            <div className="flex flex-col gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-body text-red-700">
              {[...new Map(pinLate.map((x) => [x.v.truckId ?? x.v.id, x])).values()].map(({ v, planned, can }) => (
                <div key={v.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    <b>{v.driverName} {v.tripNo}번째 운행</b>: 정한 출발 {fromMinutes(planned)}에 못 나가요 ({(v.tripNo ?? 1) > 1 ? `앞 운행 끝나고 ${fromMinutes(can)}부터 가능` : `출발 시각 설정이 ${fromMinutes(can)}`})
                  </span>
                  <button type="button" className={`${btn.small} ml-auto`} disabled={sending || !v.truckId} onClick={() => void repin(v.truckId!)}>
                    다시 계산해서 기사님 화면 업데이트
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 기사님께 보낸 운행이 있는 날짜: 다른 탭에서도 잠겨 있다는 것을 알린다 (창은 안 띄움) */}
          {tab !== "send" && sentCount > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 rounded-lg border border-[#fedf89] bg-[#fffaeb] px-4 py-2 text-body text-[#b54708]">
              🔒 기사님께 보낸 운행 {sentCount}개는 잠겨 있어요{tab === "result" || tab === "plan" ? " (보기만 되고 못 고침)" : ""}
              <button type="button" className="cursor-pointer font-semibold underline underline-offset-2" onClick={() => setTab("send")}>
                확정 목록에서 보기 →
              </button>
            </p>
          )}

          {tab === "list" && !sheet && (
            <div className="rounded-card border border-dashed border-line bg-white px-6 py-12 text-center text-body leading-relaxed text-muted">
              {/* 자동으로 불러오는 동안은 '불러오는 중'만. 두 번 다 실패했을 때만 직접 고르는 화면 */}
              {busy || autoTries.current < 2 ? (
                <b className="text-body text-brand-navy">{dayLabel(deliveryDate)} 배차 · 이력관리에서 불러오는 중… {elapsed}</b>
              ) : (
                <>
                  <b className="text-body text-ink">{dayLabel(deliveryDate)} 배차할 접수 내역을 불러오세요</b>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <button type="button" className={PICK_PRIMARY} disabled={!deliveryDate} onClick={() => void onHistory()}>
                      이력관리에서 불러오기
                      <span className="block text-sub font-normal opacity-80">추천 · 최신 접수 그대로</span>
                    </button>
                    {EXCEL_UPLOAD &&
                      excelButton(
                        <>
                          엑셀 올리기
                          <span className="block text-sub font-normal text-muted">구글 시트 접수내역 파일</span>
                        </>,
                        PICK_SECONDARY,
                      )}
                  </div>
                </>
              )}
            </div>
          )}
          {tab === "list" && sheet && (
            <>
              <ListBuilder
                waiting={listLoading ? [] : waiting}
                picked={listLoading ? [] : [...chosen, ...datedPending, ...datedIssueStops]}
                pendingOf={pendingOf}
                returnedOf={returnedOf}
                sentOf={sentOf}
                date={deliveryDate}
                dateLabel={dayLabel(deliveryDate)}
                checks={checks}
                urgency={urgency}
                orderDateOf={(s) => orderDate[s.id] ?? ""}
                orderBasis={orderBasis}
                locked={listLoading}
                noDate={!deliveryDate}
                onAdd={(list) => {
                  if (!deliveryDate) return;
                  // 확정한 운행이 있는 날: 잠그지 않고 묻는다 (급한 주문). 새 운행으로 따로 / 확정 풀고 다시 배차 / 취소
                  if (liveDayLocks.length > 0) return setAddAsk(list);
                  setDateFor(list, deliveryDate);
                }}
                onRemove={(list) => setDateFor(list, null)}
                onUnloadChange={setUnload}
                onWindowChange={setWindow}
                onContactChange={setContact}
                onGovChange={setGov}
                onDateChange={moveStopDate}
                minDate={today}
                onOpenIssues={() => {
                  setIssueAll(false);
                  setTab("issues");
                }}
                footer={
                  <div className="flex flex-col gap-2">
                    {/* 담은 곳이 없거나 모두 보낸 날짜: 누르는 버튼이 아니라 안내 글 (점선 · 회색).
                        좁은 화면에서는 배차 목록이 아래로 내려가 '왼쪽'이 틀려서 '대기 목록'이라고 쓴다 */}
                    {allSent || (chosen.length === 0 && datedIssueStops.length === 0) ? (
                      <p className="rounded-lg border border-dashed border-line px-4 py-3 text-center text-body font-semibold text-muted">
                        {allSent ? "🔒 모두 보낸 곳이에요 · 더 짜려면 대기 목록에서 [+ 넣기]" : "대기 목록에서 [+ 넣기]로 담으세요"}
                      </p>
                    ) : (
                    <button
                      type="button"
                      className={`${buttonClass("lg", "primary")} w-full shadow-[0_4px_12px_rgba(31,42,97,0.22)] disabled:shadow-none`}
                      disabled={!deliveryDate || (chosen.length === 0 && datedIssueStops.length === 0) || geocoding || allSent}
                      onClick={() => {
                        // 확인 필요가 있으면 누를 때 알림: 그곳은 이번 배차 계획에서 빠진다
                        if (datedIssueStops.length > 0) {
                          const go = () => {
                            setIssueAll(false);
                            setTab("issues");
                          };
                          if (chosen.length === 0) {
                            window.alert(`확인 필요 ${datedIssueStops.length}곳의 주소를 먼저 고쳐 주세요.`);
                            return go();
                          }
                          if (!window.confirm(`확인 필요 ${datedIssueStops.length}곳은 주소를 고치기 전까지 배차 계획에서 빠집니다.\n\n그대로 진행할까요? (취소 → 주소 확인 필요로 이동)`)) return go();
                        }
                        openPlan();
                      }}
                    >
                      {`다음: 배차 계획 → (${chosen.length}곳 · ${formatKg(chosenKg)})`}
                    </button>
                    )}
                  </div>
                }
              />
            </>
          )}

          {tab === "plan" && datedPending.length > 0 && (
            <p className="rounded-lg border border-line bg-white px-4 py-2 text-sub text-muted">
              {datedPending.length}곳은 아직 불러오는 중입니다. 끝나면 배차 계획에 들어갑니다.
            </p>
          )}
          {tab === "plan" && chosen.length === 0 && (
            <p className="rounded-card border border-dashed border-line bg-white px-5 py-10 text-center text-body text-muted">
              {dayLabel(deliveryDate)} 배차 목록이 비어 있습니다.
            </p>
          )}
          {/* 도로 거리를 못 받으면 멈추지 않고 임시(직선 거리)로 짜고 알린다. [다시 받기]로 정확하게 다시 */}
          {tab === "plan" && plan && travel && (!travel.live || !!travel.error) && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-[#fcd34d] bg-[#fffbeb] px-4 py-2.5 text-body text-[#92400e]">
              <span>
                도로 거리를 못 받아 <b>임시로</b> 짰어요{travel.live ? "" : " (TMAP 키 없음)"}. 기사님께 보내기 전에 다시 받아 보세요.
              </span>
              <button type="button" className={`${btn.secondary} ml-auto`} disabled={!!travelProgress} onClick={() => void loadTravel(chosen, true)}>
                {travelProgress ?? "다시 받기"}
              </button>
            </div>
          )}
          {/* [다음: 배차 계획]을 누르면 바로 출고 창고 · 기사님 고르기 (도로 거리는 고르는 동안 받는다, 2026-12-13) */}
          {tab === "plan" && chosen.length > 0 && (
            <PlanView
              plan={plan}
              waiting={
                <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-dashed border-line bg-white px-4 py-3 text-body text-muted">
                  {travelProgress ? (
                    <b className="text-brand-navy">{travelProgress} (다 받으면 배차 계획이 나와요)</b>
                  ) : (
                    <button type="button" className={btn.primary} onClick={() => void loadTravel(chosen)}>
                      계획 보기
                    </button>
                  )}
                </div>
              }
              lockedDriver={(id) => dayLocks.some((l) => l.truckId === id)}
              routeLoading={routeLoading}
              routeQuota={!!plan && plan.routeTrips.some((v) => planKit.find(v).route?.quota)}
              stopById={stopById}
              dateLabel={dayLabel(deliveryDate)}
              distanceNote={
                !travel ? null : travel.live ? (
                  // 잘 받았으면 아무것도 안 적는다. 못 받은 구간 · 오류만
                  !travel.failed && !travel.error ? null : <>
                    {travel.failed > 0 && <span className={badge.differ} title="이 구간은 도로 거리를 못 받아 직선 거리로 임시 계산">{travel.failed}구간 임시</span>}
                    {travel.error && <span className="text-red-700">{travel.error}</span>}
                  </>
                ) : (
                  <span title="TMAP 키가 없어 직선 거리로 임시 계산 (시간은 × 1.5배로 넉넉하게)">임시 (직선 거리)</span>
                )
              }
              departTime={departTime}
              onDepartTime={(x) => {
                setDepartTime(x);
                resetResult();
              }}
              drivers={dayDrivers}
              onDriversChange={(next) => editDrivers(baseOf(next))}
              onAutoFit={autoFitDrivers}
              driversPicked={driversPicked && !repicking}
              pickedFromLast={pickedFromLast}
              onConfirmPick={confirmPick}
              onRepick={() => setRepicking(true)}
              maxStops={maxStops}
              onMaxStops={(n) => {
                setMaxStops(n);
                resetResult();
              }}
              maxSpanKm={maxSpanKm}
              onMaxSpanKm={(n) => {
                setMaxSpanKm(n);
                resetResult();
              }}
              tripsPerTruck={tripsPerTruck}
              onTripsPerTruck={(n) => {
                setTripsPerTruck(n);
                resetResult();
              }}
              tripsOf={tripsOf}
              depots={depotList}
              depotStops={chosen}
              lineDepots={lineDepots}
              lineAuto={lineAuto}
              depotLocked={(id) => {
                const s = stopById[id];
                return !!s && !!lockOfStop(dayLocks, s);
              }}
              depotMissing={depotMissing.length}
              onLineDepots={pickLineDepots}
              onDepotsChanged={() => setDepotsVer((v) => v + 1)}
              onTripsOf={(id, n) => {
                setTripsOf((prev) => {
                  const next = { ...prev };
                  if (n == null) delete next[id];
                  else next[id] = n;
                  return next;
                });
                resetResult();
              }}
              reloadMin={reloadMin}
              onReloadMin={setReloadMin}
              rest={rest}
              onRest={(r) => {
                setRestFrom(r?.from ?? null);
                if (r) {
                  setRestTo(r.to);
                  setRestLen(r.len);
                }
                resetResult();
              }}
              endTime={endTime}
              onEndTime={(x) => {
                setEndTime(x);
                resetResult();
              }}
              onRun={() => {
                setNotice(null);
                void runDispatch(chosen);
              }}
              running={routeProgress}
            />
          )}

          {tab === "result" && !routed && (
            <p className="rounded-card border border-dashed border-line bg-white px-5 py-10 text-center text-body text-muted">
              아직 배차 결과가 없습니다.
            </p>
          )}
          {tab === "result" && routed && (
            <section ref={resultBox} className="rounded-card shadow-card border border-line bg-white px-5 py-[18px]">
              <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="flex flex-wrap items-center gap-2 text-card font-bold text-ink">
                {dayLabel(deliveryDate)} 배차 결과
                <span className={badge.info}>
                  기사 {truckCount}명 · 운행 {routed.length}개
                </span>
                {unassigned.length > 0 && <span className={badge.issue}>못 보낸 운행 {unassigned.length}개</span>}
                {lateStops > 0 && <span className={badge.blocked}>희망 시간 못 맞춤 {lateStops}곳</span>}
                <span className={badge.neutral}>{routeService}</span>
                {routed.some((v) => v.error) && <span className={badge.differ}>일부 운행 길찾기 실패 → 직선 추정</span>}
                {saving && (saving.vehicles > 0 || saving.km > 0) && (
                  <span className={badge.ok} title="창고에서 먼 곳부터 채우는 기본 방식과 비교 (직선 거리 기준)">
                    동선 최적화: 운행 {saving.vehicles}개 · {saving.km}km 줄임
                  </span>
                )}
              </h2>
              <span className="ml-auto flex items-center gap-3">
                {routed.some((v) => v.locked) && (
                  <button
                    type="button"
                    className="cursor-pointer text-sub font-semibold text-muted underline-offset-2 hover:text-brand-navy hover:underline"
                    onClick={() => setOnlyLocked(!onlyLocked)}
                    title="누르면 확정 운행만 보기 / 전체 보기"
                  >
                    {onlyLocked ? "전체 보기" : `확정 ${routed.filter((v) => v.locked).length}개만 보기`}
                  </button>
                )}
                {progress && <SendAction progress={progress} sending={sending} adminHref={`/quote/delivery/admin?date=${deliveryDate}`} onLockAll={lockAll} onSend={() => setTab("send")} />}
              </span>
              </div>
              {routed.some((v) => v.quota) && (
                <p className="mb-3 rounded-lg border border-[#fedf89] bg-[#fffaeb] px-4 py-2 text-body text-[#b54708]" title="TMAP 오늘 사용량이 다 떨어진 길찾기가 있어, 일부 운행은 남은 다른 TMAP 길찾기(순서 고정 · 화물차 기본 길 · 승용차 길)로 계산했습니다. 승용차 길이면 트럭이 못 가는 길이 섞였을 수 있어요.">
                  TMAP 오늘 사용량 부족 → 운행 {routed.filter((v) => v.quota).length}개는 다른 길로 계산
                  {routed.some((v) => v.source === "car") && " (승용차 길 표시된 운행은 트럭 길 확인)"}
                </p>
              )}
              {notice && (
                <p className="mb-3 flex items-center gap-2 rounded-lg border border-[#b7e0c4] bg-[#e6f6ec] px-4 py-2 text-body text-[#1e7a3c]">
                  {notice}
                  <button type="button" className="ml-auto cursor-pointer text-[#1e7a3c]" onClick={() => setNotice(null)} aria-label="안내 닫기">
                    ✕
                  </button>
                </p>
              )}
              {fixes.length > 0 && (
                <div className="mb-3 flex flex-col gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-body text-red-700">
                  {fixes.slice(0, 4).map((f) => {
                    const v = routed.find((x) => x.id === f.vid)!;
                    const first = f.late[0];
                    const st = stopById[first.stopId];
                    const sent = v.locked && sendStateOf(v, links, stopById).state !== "none";
                    return (
                      <div key={f.vid} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                          <b>{v.driverName ? `${v.driverName} · ${v.tripNo}번째 운행` : tripLabel(v.id)}</b> · {st?.apartment} {first && fromMinutes(first.arrive)} 도착 · 희망 {windowLabel(st?.timeWindow)} 넘음
                          {f.late.length > 1 && ` 외 ${f.late.length - 1}곳`}
                        </span>
                        <span className="ml-auto flex items-center gap-2">
                          {f.kind === "locked" && <span className="text-body">확정한 운행{sent ? " · 링크 보냄 (다시 짜면 확정 목록에서 다시 보내야 함)" : ""}</span>}
                          {f.kind === "reorder" && (
                            <button type="button" className={btn.small} disabled={editing} onClick={() => replanTrip(v.id)} title="이 운행 순서만 바꾸면 희망 시간에 맞습니다 (다른 운행은 그대로)">
                              이 운행 다시 짜기
                            </button>
                          )}
                          {f.kind === "replan" && (
                            <button type="button" className={btn.small} onClick={() => setTab("plan")} title="순서만으로는 안 맞습니다. 다른 기사·운행으로 옮겨야 합니다 (확정 운행은 그대로)">
                              배차 계획에서 다시 짜기 →
                            </button>
                          )}
                          {f.kind === "locked" && (
                            <button type="button" className={btn.small} onClick={() => toggleLock(v)} title="확정을 풀면 고치는 방법을 다시 알려 드립니다">
                              확정 풀기
                            </button>
                          )}
                        </span>
                      </div>
                    );
                  })}
                  {fixes.length > 4 && <span className="text-body">… 외 운행 {fixes.length - 4}개</span>}
                </div>
              )}
              {addedDrivers > 0 && (
                <p className="mb-3 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-body text-[#8a5a00]">
                  기사가 모자라 <b>추가 기사 {addedDrivers}명</b>으로 배정함
                </p>
              )}
              {lockDropped > 0 && (
                <p className="mb-3 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-body text-[#8a5a00]">
                  배송지가 빠져 확정을 푼 운행 {lockDropped}개
                </p>
              )}
              {unassigned.length > 0 && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-body text-red-700">
                  <b>못 보낸 운행 {unassigned.length}개</b>
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {unassigned.map((u) => (
                      <li key={u.tripId} className="flex flex-wrap items-center gap-2">
                        <span className={badge.blocked}>{u.reason}</span>
                        <span>
                          {areaLabel(u.stopIds.map((id) => stopById[id]?.address ?? "")) || REGION_BY_ID[u.regionId]?.name} · {formatKg(u.loadKg)} · {u.stopIds.map((id) => stopById[id]?.apartment).join(", ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ResultView
                depots={depotList}
                onDepotPick={(id, depotId) => routed && setRouted(routed.map((x) => (x.id === id ? { ...x, depotPick: depotId || undefined, edited: true } : x)))}
                vehicles={routed}
                stopById={stopById}
                depotNotes={depotNotes}
                depotLoads={depotLoads}
                departOf={departOf}
                sched={sched}
                restRule={rest}
                urgentOf={(id) => !!urgency[id]?.urgent}
                focusId={focusId}
                onFocus={setFocusId}
                onExclude={(id) => void excludeAndRerun(id)}
                flagOf={(id) => flags[id]}
                onPullOut={(id) => void pullOut([id])}
                onKeepFlag={keepFlag}
                onToggleLock={toggleLock}
                onReorder={reorderStop}
                onMove={moveStop}
                onReassign={reassign}
                onAddStop={addStop}
                candidatesFor={candidatesFor}
                drivers={dayDrivers}
                onlyLocked={onlyLocked}
                sentIds={sentIds}
                editing={editing}
                approved={approved}
                endMin={toMinutes(endTime)}
                onWindowChange={setWindowInResult}
                onReplanTrip={replanTrip}
              />
              {approved && (
                <div className="mt-4 flex items-center justify-end">
                  <button type="button" className={btn.small} onClick={() => setApproved(false)} title="보낸 운행을 고치면 [확정 목록]에서 다시 보낸다">
                    운행 다시 고치기
                  </button>
                </div>
              )}
            </section>
          )}
          {tab === "send" && (
            <SendView
              depots={depotList}
              date={deliveryDate}
              today={office?.today ?? today}
              company={office?.company ?? ""}
              routed={routed}
              building={!routed && (!!busy || !!routeProgress)}
              stopById={stopById}
              links={office?.links ?? []}
              sending={sending}
              onLink={linkFor}
              onDayLink={dayLinkFor}
              onSendDay={(truckId) => sendDayLink(deliveryDate, truckId, mode).catch((e) => ({ ok: false, mock: false, message: e instanceof Error ? e.message : String(e) }))}
              realSend={realSend}
              confirmedDates={confirmedDates}
              onPickDate={openSendDate}
              onCancel={(truckId, label, fromTrip) => void cancelSend(truckId, label, fromTrip)}
              onFinish={(token, label) => void finishTrip(token, label)}
              unlocked={(routed ?? []).filter((v) => !v.locked).length}
              blocked={flaggedInRoute.length}
              onPrint={setReleaseFor}
              onGoResult={() => setTab("result")}
              adminHref={`/quote/delivery/admin?date=${deliveryDate}`}
            />
          )}

          {tab === "issues" && (
            <section className="rounded-card shadow-card border border-line bg-white px-5 py-[18px]">
              <h2 className={sectionTitle}>
                주소 확인 필요
                {/* 볼 범위: 두 칸이 늘 보이고 고른 칸만 흰 바탕 (자리 고정) */}
                {issueStops.length > 0 && (
                  <span className="ml-auto inline-flex rounded-lg bg-canvas p-0.5 text-body font-semibold" role="group" aria-label="확인 필요 범위">
                    {[
                      { all: false, label: `${deliveryDate ? md(deliveryDate) : "이 날짜"} 목록 ${datedIssueStops.length}곳` },
                      { all: true, label: `전체 ${issueStops.length}곳` },
                    ].map((o) => (
                      <button
                        key={String(o.all)}
                        type="button"
                        aria-pressed={issueAll === o.all}
                        onClick={() => setIssueAll(o.all)}
                        className={`cursor-pointer rounded-md px-3 py-1 ${issueAll === o.all ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </span>
                )}
              </h2>
              {/* 무엇을 보고 있는지 한 문장으로 (권역은 표에서 묶여 보임) */}
              <p className="mb-3 text-body text-ink">
                {issueAll ? (
                  <>
                    전체 <b>{issueStops.length}곳</b>
                    {datedIssueStops.length > 0 ? ` 중 ${datedIssueStops.length}곳은 ${dayLabel(deliveryDate)} 배차 목록에 있습니다.` : "을 보고 있습니다."}
                  </>
                ) : datedIssueStops.length > 0 ? (
                  <>
                    {dayLabel(deliveryDate)} 배차 목록 중 <b className="text-red-700">{datedIssueStops.length}곳</b>은 주소를 고쳐야 배차에 들어갑니다.
                  </>
                ) : (
                  <>{dayLabel(deliveryDate)} 배차 목록에는 고칠 곳이 없습니다.</>
                )}
              </p>
              {loading && <p className="py-10 text-center text-body text-muted">주소 확인 중…</p>}
              <IssueTable
                stops={loading ? [] : issueList}
                onApply={applyFix}
                onRemove={(s) => {
                  if (window.confirm(`${s.apartment}을(를) 배차 목록에서 빼고 대기 목록으로 돌릴까요?`)) setDateFor([s], null);
                }}
                confirmedLabel={(s) => {
                  const d = dateOf(s);
                  return d ? `${md(d)} 배차 목록에 있음` : null;
                }}
              />
            </section>
          )}
        </>
      )}

    </div>
  );
}
