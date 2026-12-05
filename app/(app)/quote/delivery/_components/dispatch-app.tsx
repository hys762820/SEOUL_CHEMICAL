"use client";

import { DateField } from "./date-field";
import { useEffect, useMemo, useRef, useState } from "react";
import { confirmChanges, saveDriverEmployment, geocodeAddresses, loadChanges, loadDeliveryStore, loadHistory, parseUpload, routeVehicles, saveDeliveryStore, travelTimes, type GeocodeItem } from "../actions";
import { loadContacts, saveContacts, setSavedContact, withContact, type SavedContacts } from "../_lib/contacts";
import type { ParsedSheet } from "../_lib/excel";
import { findAffected, type Affected } from "../_lib/outside";
import { mergeSheets, type MergeDiff } from "../_lib/merge-sheets";
import { byQuote, changeText, mustPull, type DeliveryChange } from "../_lib/changes";
import { findLinkedQuotes, loadOffice, makeDriverLink, sendLinkToDriver } from "../link-actions";
import { progressOf, sendStateOf, type LinkLite } from "../_lib/send-progress";
import { datesOf, diffStore, isEmptyChange, outsideChanges, outsideCount, takeFrom, toConfirmations, type OutsideChange, type StoreSnapshot } from "../_lib/store";
import { confirmedDateOf, loadConfirmations, saveConfirmations, withStopDate, type Confirmations } from "../_lib/confirmations";
import { DEFAULT_MAX_SPAN_KM, DEFAULT_MAX_STOPS, estimateLeg, planVehicles, roadMinutes, timeline, toMinutes } from "../_lib/dispatch";
import { assignTripsUrgentIfShort, fitDrivers, loadDrivers, saveDrivers, tonLabel, tripDepartures, type Driver } from "../_lib/fleet";
import { driverWarnings, largestTruckFor, truckSizeOf } from "../_lib/drivers";
import { checkNotes, weekdayName, type NoteCheck } from "../_lib/notes";
import { buildPlan, DRIVE_MARGIN, reorderTrip, tripWindow, windowCostOf } from "../_lib/plan";
import { DEPOT, REGIONS, REGION_BY_ID } from "../_lib/regions";
import { releaseOrderHtml } from "../_lib/release-order";
import { addToTrip, moveInTrip, moveToTrip, reassignTrip } from "../_lib/edit";
import { distanceM } from "../_lib/geo";
import { isLocked, loadLocks, lockOfStop, lockTrip, refreshLocks, remainingStops, resolveLocks, saveLocks, unlockTrip, type LockedTrip, type Locks } from "../_lib/locks";
import { findIssues, formatKg, groupStops } from "../_lib/stops";
import { loadWindows, saveWindows, setSavedWindow, withWindow, type SavedWindows, type TimeWindow } from "../_lib/time-window";
import { roadMFn, type TravelTable } from "../_lib/travel";
import type { PlannedVehicle, RoutedVehicle, Stop } from "../_lib/types";
import { orderDateOf, URGENT_DAYS, urgencyOf, type Urgency } from "../_lib/urgency";
import { IssueTable, type StopFix } from "./issue-table";
import { linkInput } from "./link-admin";
import { SendBar } from "./send-bar";
import { ListBuilder } from "./list-builder";
import { PlanView } from "./plan-view";
import { ResultView } from "./result-view";
import { badge, btn, hoverX, sectionTitle } from "./ui";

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

type Tab = "list" | "plan" | "result" | "issues";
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
type Travel = TravelTable & { key: string; live: boolean; failed: number; error?: string };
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

/** YYYY-MM-DD 다음 날 (n 이 -1 이면 전날) */
function nextDay(d: string, n = 1): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

const md = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : "");
type DateStatus = "empty" | "past" | "open" | "partial" | "done";

/** 날짜 목록 진행 상태 표시 */
function statusBadge(t: { status: DateStatus; count: number; locked: number }): { text: string; cls: string } | null {
  if (t.status === "past") return { text: "지난 날짜", cls: badge.blocked };
  if (t.status === "open") return { text: "미확정", cls: badge.neutral };
  if (t.status === "partial") return { text: `확정 ${t.locked}/${t.count}곳`, cls: badge.differ };
  if (t.status === "done") return { text: "확정", cls: badge.ok };
  return null;
}

const dayLabel = (d: string) => (d ? `${md(d)} (${weekdayName(d)})` : "날짜 미선택");

export function DispatchApp({ today }: { today: string }) {
  // 배차 날짜와 계획 설정
  // 처음에는 내일로 잡는다. 다른 날짜는 날짜 칸에서 바꾼다.
  const [deliveryDate, setDeliveryDate] = useState(() => nextDay(today));
  const [departTime, setDepartTime] = useState("08:00");
  const [maxStops, setMaxStops] = useState(DEFAULT_MAX_STOPS);
  // 근교 묶기: 한 노선 안 아파트끼리 최대 직선 거리(km). 0 이면 제한 없음
  const [maxSpanKm, setMaxSpanKm] = useState(DEFAULT_MAX_SPAN_KM);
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
  // 엑셀 올리기 시작 시각과 지금 (걸린 시간 표시용)
  const [loadStart, setLoadStart] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(0);

  // 날짜별 배차 목록 (견적번호 → 배차 날짜). 이 브라우저에 저장돼 새로고침해도 남는다.
  const [dates, setDates] = useState<Confirmations>(() => loadConfirmations());
  // 담당자가 직접 정한 약속 시간대 (견적번호 → 시간대). 이 브라우저에 저장된다.
  const [savedWindows, setSavedWindows] = useState<SavedWindows>(() => loadWindows());
  // 배차에서 직접 적은 배송지 담당자 (견적번호 → 이름). 엑셀·이력관리 값보다 우선
  const [savedContacts, setSavedContacts] = useState<SavedContacts>(() => loadContacts());
  const [tab, setTab] = useState<Tab>("list");
  const [issueRegion, setIssueRegion] = useState("");
  // 확인 필요 탭: 기본은 배차 목록에 넣은 곳만, 켜면 엑셀 전체
  const [issueAll, setIssueAll] = useState(false);
  // [제외] 뒤 짧은 안내
  const [notice, setNotice] = useState<string | null>(null);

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
  // 오늘 기사가 모자라 자동으로 넣은 추가 기사 수 (노선이 남지 않게)
  const [addedDrivers, setAddedDrivers] = useState(0);

  const weekday = weekdayName(deliveryDate);
  const dayLocks = useMemo(() => locks[deliveryDate] ?? [], [locks, deliveryDate]);

  // DB 저장 (견적번호 기준, _lib/store.ts). 처음 열 때 DB 를 읽어 브라우저 저장과 합치고(DB 가 우선),
  // 그 뒤로는 바뀐 것만 잠깐 기다렸다가 보낸다. DB 가 안 되면 지금처럼 이 브라우저에만 저장한다.
  const [dbState, setDbState] = useState<"loading" | "ok" | "off">("loading");
  const [dbError, setDbError] = useState<string | null>(null);
  const [dbSaving, setDbSaving] = useState(false);
  const synced = useRef<StoreSnapshot | null>(null);
  const snapshot = useMemo<StoreSnapshot>(() => ({ dates: datesOf(dates), windows: savedWindows, contacts: savedContacts, locks, drivers }), [dates, savedWindows, savedContacts, locks, drivers]);
  useEffect(() => {
    let alive = true;
    loadDeliveryStore()
      .then((res) => {
        if (!alive) return;
        if (!res.ok) {
          setDbState("off");
          setDbError(res.error);
          return;
        }
        const db = res.store;
        setDates((prev) => {
          const next = { ...prev, ...toConfirmations(db.dates, prev) };
          saveConfirmations(next);
          return next;
        });
        setSavedWindows((prev) => {
          const next = { ...prev, ...db.windows };
          saveWindows(next);
          return next;
        });
        setSavedContacts((prev) => {
          const next = { ...prev, ...(db.contacts ?? {}) };
          saveContacts(next);
          setStops((list) => list.map((x) => withContact(x, next)));
          return next;
        });
        setLocks((prev) => {
          const next = { ...prev, ...db.locks };
          saveLocks(next);
          return next;
        });
        if (db.drivers.length) {
          setDriversState(db.drivers);
          saveDrivers(db.drivers);
        }
        // 브라우저에만 있던 것은 synced 에 없으므로 다음 동기화 때 DB 로 올라간다
        synced.current = db;
        setDbState("ok");
      })
      .catch((e) => {
        if (!alive) return;
        setDbState("off");
        setDbError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      alive = false;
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
            saveDrivers(next);
            if (synced.current) synced.current = { ...synced.current, drivers: res.store.drivers };
            return next;
          });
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
          if (!res.ok || !synced.current || pendingMine()) return;
          const before = synced.current;
          const change = outsideChanges(before, res.store);
          const count = outsideCount(change);
          if (!count) {
            setOutside(null);
            return;
          }
          const o = { change, fresh: res.store, count };
          const w = watchRef.current;
          const rows = findAffected({ change, before, after: res.store, stops: w.stops, routed: w.routed, routeDate: w.date, locks: w.locks });
          const quotes = [...new Set([...change.dates, ...change.windows, ...change.contacts])];
          return findLinkedQuotes(quotes).then((found) => {
            const aptOf = (q: string) => w.stops.find((x) => x.orders.some((r) => r.quoteNo === q))?.apartment ?? q;
            const links = found.map((l) => ({ ...l, apt: aptOf(l.quoteNo) }));
            if (!rows.length && !links.length) {
              setOutside(o);
              return;
            }
            // 이미 배차된 건이 있으면 바로 반영하고 가운데 창으로 알린다
            takeOutside(o);
            const moved = rows.filter((r) => r.dateMoved && r.inRoute);
            if (moved.length) {
              setFlags((f) => ({ ...f, ...Object.fromEntries(moved.map((r) => [r.stopId, r.what])) }));
              setApproved(false);
            }
            setPopup({ rows, links });
          });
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
      saveConfirmations(next);
      return next;
    });
    if (change.windows.length)
      setSavedWindows((prev) => {
        const next = takeFrom(prev, fresh.windows, change.windows);
        saveWindows(next);
        setStops((list) => list.map((x) => withWindow(x, next)));
        return next;
      });
    if (change.contacts.length)
      setSavedContacts((prev) => {
        const next = takeFrom(prev, fresh.contacts ?? {}, change.contacts);
        saveContacts(next);
        setStops((list) => list.map((x) => withContact(x, next)));
        return next;
      });
    if (synced.current) synced.current = { ...synced.current, dates: fresh.dates, windows: fresh.windows, contacts: fresh.contacts ?? {} };
    setOutside(null);
  }
  useEffect(() => {
    if (dbState !== "ok" || !synced.current) return;
    const changes = diffStore(synced.current, snapshot);
    if (isEmptyChange(changes)) return;
    const target = snapshot;
    const t = setTimeout(() => {
      setDbSaving(true);
      saveDeliveryStore(changes)
        .then((r) => {
          if (r.ok) {
            synced.current = target;
            setDbError(null);
          } else setDbError(r.error);
        })
        .catch((e) => setDbError(e instanceof Error ? e.message : String(e)))
        .finally(() => setDbSaving(false));
    }, 600);
    return () => clearTimeout(t);
  }, [snapshot, dbState]);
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
  const chosenKg = chosen.reduce((sum, s) => sum + s.weightKg, 0);
  // 날짜에 넣었지만 확인 필요로 빠진 곳
  const datedIssueStops = deliveryDate ? issueStops.filter((s) => confirmedDateOf(s, dates) === deliveryDate) : [];
  const urgentWaiting = waiting.filter((s) => urgency[s.id]?.urgent).length;
  // 확인 필요 탭에 보여 줄 곳: 기본은 이 날 배차 목록에 넣은 곳, [전체 보기]면 엑셀 전체 (이 날 것 먼저)
  const issueList = issueAll ? [...datedIssueStops, ...issueStops.filter((s) => !datedIssueStops.includes(s))] : datedIssueStops;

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
      const status: DateStatus = list.length === 0 ? "empty" : d < today ? "past" : locked === 0 ? "open" : locked < list.length ? "partial" : "done";
      return { date: d, list, count: list.length, locked, status };
    });
  }, [readyStops, issueStops, dates, deliveryDate, locks, today]);
  const currentTab = dateTabs.find((d) => d.date === deliveryDate);
  const otherTabs = dateTabs.filter((d) => d.date !== deliveryDate && d.count > 0);
  // 날짜 목록: 지금 날짜도 제자리에 남긴다 (누른 날짜가 빠지면서 옆 날짜가 마우스 밑으로 밀려오지 않게)
  const listTabs = dateTabs.filter((d) => d.count > 0 || d.date === deliveryDate);

  // 도로 거리표 (배차 계획을 열 때 TMAP 으로 받는다. 저장하지 않고 이 화면에서만 쓴다)
  const [travel, setTravel] = useState<Travel | null>(null);
  const [travelProgress, setTravelProgress] = useState<string | null>(null);
  const travelBusy = useRef(false);
  const travelReady = !!travel && travel.key === travelKeyOf(chosen);
  // 표에 없는 쌍은 직선 거리 × 1.35 로 어림한다.
  const roadM = useMemo(
    () => (travel?.live ? roadMFn(travel, readyStops.filter((s) => s.coord).map((s) => ({ id: s.id, coord: s.coord! }))) : undefined),
    [travel, readyStops],
  );

  /** 고른 배송지들의 도로 거리표를 권역별로 받는다 (같은 권역끼리만 묶으므로 권역 안만 받으면 된다) */
  async function loadTravel(list: Stop[]) {
    const key = travelKeyOf(list);
    if (list.length === 0 || travelBusy.current || travel?.key === key) return;
    travelBusy.current = true;
    const groups = [...new Set(list.map((s) => s.regionId ?? ""))].map((r) => list.filter((s) => (s.regionId ?? "") === r && s.coord));
    const sec = new Map<string, number>();
    const m = new Map<string, number>();
    let failed = 0;
    let error: string | undefined;
    let service = "";
    let live = true;
    try {
      for (let i = 0; i < groups.length; i++) {
        setTravelProgress(`도로 거리 받는 중… 권역 ${i + 1}/${groups.length}`);
        const res = await travelTimes(groups[i].map((s) => ({ id: s.id, lat: s.coord!.lat, lng: s.coord!.lng })));
        service = res.service;
        if (!res.live) {
          live = false;
          break;
        }
        for (const [a, b, t, d] of res.pairs) {
          sec.set(`${a}>${b}`, t);
          if (d > 0) m.set(`${a}>${b}`, d);
        }
        failed += res.failed;
        error ??= res.error;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      setTravel({ key, live, sec, m, service, failed, error });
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
        ? buildPlan({ stops: chosen, drivers, rules: { tripsPerTruck, reloadMin, endMin: toMinutes(endTime) }, maxStops, maxSpanKm, departMin, isUrgent: (id) => !!urgency[id]?.urgent, roadM })
        : null,
    [tab, chosen, drivers, tripsPerTruck, reloadMin, endTime, maxStops, maxSpanKm, departMin, urgency, travelReady, roadM],
  );

  function resetResult() {
    setNotice(null);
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

  /** 기사 구분(정직원·용달): 화면에 바로 반영하고 DB 기사 정보에 저장. 자동 맞춤을 다시 돌린다 */
  function setEmployment(id: string, employment: Driver["employment"]) {
    const next = drivers.map((d) => (d.id === id ? { ...d, employment } : d));
    setDriversState(next);
    saveDrivers(next);
    lastFit.current = "";
    void saveDriverEmployment(id, employment ?? null).then((r) => {
      if (!r.ok) setError(`기사 구분을 저장하지 못했습니다: ${r.error}`);
    });
  }

  /** 화면에서 담당자가 기사를 바꿀 때. 휴대폰·이름만 바꾸면 배차에 영향이 없으므로 결과와 자동 맞춤을 그대로 둔다 */
  function editDrivers(next: Driver[]) {
    const key = (list: Driver[]) => JSON.stringify(list.map((d) => [d.id, d.active, d.capacityKg, d.regions]));
    if (key(next) === key(drivers)) {
      setDriversState(next);
      saveDrivers(next);
      return;
    }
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

  // 줄의 날짜 칸으로 다른 날짜에 보내면 그 줄이 목록에서 사라진다. 잘못 만진 줄 알지 않게
  // 아래에 5초 안내([되돌리기])를 띄우고, 위쪽 다른 날짜 목록의 그 날짜를 잠깐 반짝인다.
  const [moved, setMoved] = useState<{ stop: Stop; to: string; from: string | null } | null>(null);
  const [flashDate, setFlashDate] = useState<string | null>(null);
  const movedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function moveStopDate(s: Stop, d: string | null) {
    const from = confirmedDateOf(s, dates);
    setDateFor([s], d);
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
  // 올린 엑셀은 이 화면에서만 기억한다 (나가거나 새로고침하면 잊음, 브라우저에 저장하지 않음).
  // 올린 뒤에는 위쪽 [이력관리 | 엑셀 | 합쳐 보기]로 다시 올리지 않고 바꿔 본다.
  const [excelFile, setExcelFile] = useState<{ sheet: ParsedSheet; name: string } | null>(null);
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
    const res = await withTimeout(parseUpload(fd), 60_000, "엑셀 읽기가 1분 넘게 걸려 멈췄습니다. 다시 올려 주세요.");
    if ("error" in res) {
      setError(res.error);
      setBusy(null);
      return;
    }
    const excel = { sheet: res, name: file.name };
    setExcelFile(excel);
    const base = historyBase.current;
    if (merge && base) {
      await applyMerged(base, excel);
      return;
    }
    await applyParsed(res, { source: "excel", fileName: file.name });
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
      // 합쳐 보던 중이면 새 이력관리에 기억해 둔 엑셀을 다시 합친다
      if (sheet?.source === "merged" && excelFile) await applyMerged(res, excelFile);
      else await applyParsed(res, { source: "history", fileName: `이력관리 · 발주된 건 ${res.receipts}건` });
    } catch (e) {
      setError(`이력관리를 불러오지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(null);
      setGeo((g) => (g ? { ...g, done: g.total } : { done: 0, total: 0, first: 0, service: "", storable: false, failed: 0, apiError: null }));
    }
  }

  // 들어오면 이력관리에서 자동으로 불러온다 (DB 에 저장한 날짜·시간을 먼저 읽은 뒤)
  const autoLoaded = useRef(false);
  useEffect(() => {
    if (autoLoaded.current || dbState === "loading" || sheet || busy || !deliveryDate) return;
    autoLoaded.current = true;
    void onHistory();
  });

  /** 읽은 줄 → 아파트별로 묶기 → 그 날짜로 확정된 곳은 바로 배차 목록 → 주소를 좌표로 (엑셀 · 이력관리 같은 흐름) */
  async function applyParsed(res: ParsedSheet, from: { source: Sheet["source"]; fileName: string }, merge?: Sheet["merge"]) {
    const built = groupStops(res.rows).map((s) => withContact(withWindow(s, savedWindows), savedContacts));
    // 엑셀에 확정 배송일이 적힌 곳은 그 날짜 배차 목록에 바로 넣는다 (고른 날짜면 지금 화면의 배차 목록).
    // 나머지는 대기 목록에서 클릭으로 넣는다.
    // 배차에서 이미 정해 둔 날짜(DB·이 브라우저)가 있으면 그 값이 우선이다
    const auto = built.filter((s) => s.sheetDate && !confirmedDateOf(s, dates));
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
      source: from.source,
      fileName: from.fileName,
      sheetName: res.sheetName,
      rowCount: res.rows.length,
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
    const all = [...new Set(list.filter((s) => !s.issues.includes("no-address") && !s.issues.includes("out-of-area")).map((s) => s.address))];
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

  /** 배송지 담당자 바꾸기. 비우면 엑셀·이력관리 값으로 */
  function setContact(id: string, name: string | null) {
    const s = stopById[id];
    if (!s) return;
    const next = setSavedContact(savedContacts, s, name);
    setSavedContacts(next);
    saveContacts(next);
    setStops((prev) => prev.map((x) => (x.id === id ? withContact(x, next) : x)));
  }

  /** 배차 결과에서 약속 시간 바꾸기: 다시 배차하지 않고 도착 예정·늦음만 다시 계산한다 */
  function setWindowInResult(id: string, w: TimeWindow | null) {
    const s = stopById[id];
    if (!s) return;
    const next = setSavedWindow(savedWindows, s, w);
    setSavedWindows(next);
    saveWindows(next);
    setStops((prev) => prev.map((x) => (x.id === id ? withWindow(x, next) : x)));
    setApproved(false);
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
    const best = planVehicles(free, { depot: DEPOT.coord, maxStops, maxSpanKm });
    const base = planVehicles(free, { depot: DEPOT.coord, maxStops, maxSpanKm, optimize: false });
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
    const trips = free.length > 0 ? buildPlan({ stops: free, drivers, rules, maxStops, maxSpanKm, departMin, isUrgent: (id) => !!urgency[id]?.urgent, roadM }).trips : [];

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
      // 확정 노선은 그 기사 차 크기, 새 노선은 오늘 기사 중 이 톤수 차의 가장 큰 값 (누가 가도 지나갈 수 있게)
      truck: lockedIds.has(v.id)
        ? truckSizeOf(drivers.find((d) => d.id === v.truckId))
        : largestTruckFor(active, v.capacityKg ?? (v.type === "5톤" ? 5000 : 4500)),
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
    // 화물차 경로가 승용차 도로 거리보다 30% 넘게 길면 표시
    const detourOf = (v: PlannedVehicle, legs: { distanceM: number }[]) => {
      if (!roadM) return undefined;
      const pts = [DEPOT.coord, ...v.stops.map((s) => byId[s.stopId].coord!), DEPOT.coord];
      let car = 0;
      for (let i = 1; i < pts.length; i++) car += roadM(pts[i - 1], pts[i]);
      const truck = legs.reduce((sum, l) => sum + l.distanceM, 0);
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
    const asgOpts = {
      departMin,
      durationOf: (v: PlannedVehicle, start: number) => tl(v, start).back - start,
      urgentCount: (v: PlannedVehicle) => v.stops.filter((s) => urgency[s.stopId]?.urgent).length,
      windowOf: (v: PlannedVehicle) => tripWindow(v, byId),
      windowCost: (v: PlannedVehicle, start: number) => windowCostOf(tl(v, start)),
      taken,
    };
    // 노선이 남지 않게: 오늘 기사로 다 못 보내면 "추가 기사"(5톤)를 필요한 만큼 넣어 다시 배정한다.
    // 담당자가 결과를 보고 실제 기사를 늘리거나(배차 계획) 그 아파트를 다른 날로 옮긴다.
    let asg = assignTripsUrgentIfShort(trips, active, rules, asgOpts);
    if (asg.unassigned.length > 0) asg = assignTripsUrgentIfShort(trips, active, rules, { ...asgOpts, grow: { capacityKg: 5000 } });
    setAddedDrivers(asg.trucks.filter((k) => k.id.startsWith("추가-") && k.trips.length > 0).length);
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

  // 결과에서 손으로 고치기 (순서 바꾸기·다른 노선으로 옮기기). 다시 배차하지 않고 바뀐 노선만 길을 새로 받는다.
  const [editing, setEditing] = useState(false);
  async function applyEdit(next: RoutedVehicle[], changed: string[]) {
    if (!routed) return;
    setError(null);
    setEditing(true);
    try {
      const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      const startAt = deliveryDate ? `${deliveryDate}T${hh(departMin)}:00+09:00` : undefined;
      const targets = next.filter((v) => changed.includes(v.id));
      const res = targets.length
        ? await routeVehicles(
            targets.map((v) => ({
              id: v.id,
              points: [DEPOT.coord, ...v.stops.map((s) => stopById[s.stopId].coord!), DEPOT.coord],
              stopIds: v.stops.map((s) => s.stopId),
              capacityKg: v.capacityKg ?? 5000,
              truck: truckSizeOf(drivers.find((d) => d.id === v.truckId)),
              keepOrder: true,
              startAt,
            })),
          )
        : { routes: [] };
      const byId = new Map(res.routes.map((r) => [r.id, r]));
      const out = next.map((v) => {
        const r = byId.get(v.id);
        return r ? { ...v, legs: r.legs, path: r.path, source: r.source, error: r.error, truckDetourPct: undefined } : v;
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
    !v?.locked || window.confirm(`${v.id}은(는) 확정한 노선입니다. 전화로 맞춘 시간이 바뀔 수 있습니다.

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
    const r = moveToTrip(routed, fromId, i, toId, (id) => stopById[id].coord!, DEPOT.coord);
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
      setNotice(`${v.id}: 지금 순서가 약속 시간에 가장 잘 맞습니다. 기사·출발 시각을 바꿔 보세요.`);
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
    const d = drivers.find((x) => x.id === driverId);
    if (!v || !d || !confirmLockedEdit(v)) return;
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
    const coordOf = (id: string) => stopById[id].coord!;
    const r = addToTrip(routed, tripId, { stopId, pieceKg: s.weightKg }, coordOf, DEPOT.coord);
    if (!r.changed.length) return;
    if (r.overKg > 0 && !window.confirm(`${tripId}에 ${formatKg(r.overKg)}이 더 실려 차 톤수를 넘습니다.

그래도 넣을까요?`)) return;
    const next = withStopDate(dates, [s], deliveryDate);
    setDates(next);
    saveConfirmations(next);
    void applyEdit(r.trips, r.changed);
  }

  // 노선에 넣을 수 있는 대기 목록 아파트: 같은 권역, 노선 첫 곳에서 가까운 순 20곳
  const candidatesFor = (v: RoutedVehicle): Stop[] => {
    const first = stopById[v.stops[0]?.stopId]?.coord;
    if (!first) return [];
    return waiting
      .filter((s) => s.regionId === v.regionId && s.coord && s.issues.length === 0)
      .sort((a, b) => distanceM(first, a.coord!) - distanceM(first, b.coord!))
      .slice(0, 20);
  };
  const [onlyLocked, setOnlyLocked] = useState(false);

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
    setNotice(`${s.apartment}: 대기 목록으로 돌아감 · 남은 곳으로 노선 다시 짬`);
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

  // 진행 줄: 이 날짜 기사 링크 (보냈는지 · 보낸 뒤 바뀌었는지)
  const [links, setLinks] = useState<LinkLite[]>([]);
  const [realSend, setRealSend] = useState(false);
  const [sending, setSending] = useState(false);
  const reloadLinks = async (date = deliveryDate) => {
    const r = await loadOffice(date).catch(() => null);
    if (!r?.ok) return;
    setLinks(r.state.links.map(({ token, tripId, truckId, stopKey, departedAt }) => ({ token, tripId, truckId, stopKey, departed: departedAt != null })));
    setRealSend(r.state.realSend);
  };
  const hasRoutes = !!routed?.length;
  useEffect(() => {
    if (!hasRoutes) return;
    let alive = true;
    loadOffice(deliveryDate)
      .then((r) => {
        if (!alive || !r.ok) return;
        setLinks(r.state.links.map(({ token, tripId, truckId, stopKey, departedAt }) => ({ token, tripId, truckId, stopKey, departed: departedAt != null })));
        setRealSend(r.state.realSend);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [deliveryDate, hasRoutes]);
  const progress = routed ? progressOf(routed, links, stopById) : null;

  /** [남은 노선 확정하기]: 확정 안 한 노선을 모두 확정 */
  function lockAll() {
    if (!routed) return;
    let next = dayLocks;
    for (const v of routed) if (!v.locked && v.truckId && v.tripNo != null) next = lockTrip(next, routed, v, stopById);
    updateDayLocks(next);
    setRouted(routed.map((x) => ({ ...x, locked: isLocked(next, x.truckId, x.tripNo) })));
  }

  /** [기사에게 보내기]: 안 보낸 노선(보낸 뒤 바뀐 노선 포함)마다 링크를 만들어 기사에게 보낸다 */
  async function sendAll() {
    if (!routed) return;
    if (flaggedInRoute.length) {
      window.alert(`일정이 바뀐 곳이 있어 보낼 수 없습니다.\n\n${flaggedInRoute.map((x) => `· ${x.apt}: ${x.what}`).join("\n")}\n\n빨간 줄에서 [노선에서 빼기] 또는 [그대로 두기]를 먼저 누르세요.`);
      return;
    }
    const all = routed.map((v) => ({ v, ...sendStateOf(v, links, stopById) })).filter((x) => x.state !== "sent");
    // 기사님이 출발한 노선은 다시 보내지 않는다 (진행 기록이 사라짐). 관리자 모드에서 바뀐 곳만 [빼기]
    const departed = all.filter((x) => x.state === "changed" && x.link?.departed);
    if (departed.length)
      window.alert(
        `기사님이 이미 출발한 노선은 다시 보내지 않습니다.\n\n${departed.map((x) => `· ${x.v.driverName ?? x.v.id} · ${x.v.tripNo ?? ""}노선`).join("\n")}\n\n관리자 모드에서 바뀐 곳만 [빼기] 하세요.`,
      );
    const targets = all.filter((x) => !departed.includes(x));
    if (!targets.length) return;
    const noDriver = targets.filter((x) => !x.v.truckId || !drivers.some((d) => d.id === x.v.truckId));
    if (noDriver.length) {
      window.alert(`기사 관리에 없는 기사가 있습니다.\n\n${noDriver.map((x) => `· ${x.v.driverName ?? x.v.id} · ${x.v.tripNo ?? ""}노선`).join("\n")}\n\n배차 결과에서 기사를 바꾸세요.`);
      return;
    }
    const who = targets.map(({ v, state }) => {
      const d = drivers.find((x) => x.id === v.truckId)!;
      const warn = driverWarnings(d);
      return `· ${d.name} → ${v.tripNo}노선 ${v.stops.length}곳${state === "changed" ? " (바뀐 노선 다시)" : ""}${warn.length ? ` ⚠ ${warn.join(", ")}` : ""}`;
    });
    const n = new Set(targets.map((x) => x.v.truckId)).size;
    const ok = window.confirm(
      `${deliveryDate} (${weekday}) 기사 ${n}명에게 배송 링크를 보냅니다${realSend ? "" : " (모의 발송)"}\n\n${who.join("\n")}\n\n보내면 관리자 모드에서 진행 상황을 볼 수 있습니다.`,
    );
    if (!ok) return;
    setSending(true);
    setError(null);
    const failed: string[] = [];
    try {
      for (const { v, state } of targets) {
        const r = await makeDriverLink(linkInput(v, stopById, deliveryDate, departOf[v.id] ?? departMin, v.truckId!), state === "changed").catch(
          (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "링크를 만들지 못했습니다" }),
        );
        if (!r.ok) {
          failed.push(`${v.id}: ${r.error}`);
          continue;
        }
        const sent = await sendLinkToDriver(r.token).catch(() => ({ ok: false, message: "보내지 못했습니다" }));
        if (!sent.ok) failed.push(`${v.id}: ${sent.message}`);
      }
    } finally {
      await reloadLinks();
      setSending(false);
    }
    if (failed.length) setError(`보내지 못한 노선 ${failed.length}개 · ${failed.join(" / ")}`);
    else {
      setApproved(true);
      setNotice(`기사 ${n}명에게 보냄${realSend ? "" : " (모의 발송)"} · [관리자 모드 열기]로 진행 상황을 보세요`);
    }
  }

  function printReleaseOrders(vehicles: RoutedVehicle[]) {
    const w = window.open("", "_blank");
    if (!w) {
      setError("팝업이 차단됐습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
      return;
    }
    w.document.write(releaseOrderHtml({ deliveryDate, weekday, departOf, vehicles, stopById, vehicleNoOf: (truckId) => drivers.find((d) => d.id === truckId)?.vehicleNo }));
    w.document.close();
  }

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
    setPopup((p) => (p ? { ...p, rows: p.rows.map((r) => (out.has(r.stopId) && r.inRoute ? { ...r, done: "노선에서 뺌" } : r)) } : p));
    setNotice(`${stopIds.map((id) => stopById[id]?.apartment).join(", ")}: 노선에서 뺌 · 남은 곳으로 노선 다시 짬`);
  }
  // 다른 날짜의 확정 노선에 있던 곳: 그 노선 확정만 푼다 (그 날 화면에서 다시 짠다)
  function unlockOther(r: Affected) {
    if (!r.inLock) return;
    const { date, truckId, tripNo } = r.inLock;
    setLocks((prev) => {
      const next = { ...prev, [date]: unlockTrip(prev[date] ?? [], truckId, tripNo) };
      if (!next[date].length) delete next[date];
      saveLocks(next);
      return next;
    });
    setPopup((p) => (p ? { ...p, rows: p.rows.map((x) => (x.quoteNo === r.quoteNo ? { ...x, done: `확정 풂 · ${md(date)} 배차에서 다시 짜세요` } : x)) } : p));
  }
  function keepFlag(stopId: string) {
    const apt = stopById[stopId]?.apartment ?? "";
    if (!window.confirm(`${apt}을(를) 바뀐 일정과 상관없이 이 노선에 그대로 둘까요?`)) return;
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
          if (f) onUpload(f);
          e.target.value = "";
        }}
      />
    </label>
  );

  const tabs: { id: Tab; label: string; count: string; cls: string }[] = [
    { id: "list", label: "납품 일정", count: listLoading || !sheet ? "-" : `${chosen.length + datedPending.length}곳`, cls: chosen.length ? badge.info : badge.neutral },
    // 배차 목록에 넣었지만 주소 등을 고쳐야 하는 곳
    { id: "issues", label: "확인 필요 주소", count: listLoading || !sheet ? "-" : `${datedIssueStops.length}곳`, cls: !listLoading && datedIssueStops.length ? badge.issue : badge.neutral },
    { id: "plan", label: "배차 계획", count: chosen.length ? formatKg(chosenKg) : "-", cls: badge.neutral },
    {
      id: "result",
      label: "배차 결과",
      count: flaggedInRoute.length ? `🔴 ${flaggedInRoute.length}` : routed ? `기사 ${truckCount}명` : "-",
      cls: flaggedInRoute.length ? badge.blocked : routed ? badge.ok : badge.neutral,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {moved && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-[13px] text-white shadow-lg" role="status">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="이력관리에서 바뀐 내용">
          <div className="flex max-h-[85vh] w-full max-w-[640px] flex-col rounded-xl bg-white p-5 shadow-xl">
            <h2 className="mb-1 text-[16px] font-bold text-ink">📮 이력관리에서 바뀐 내용 {changes.length}건</h2>
            <p className="mb-3 text-[12.5px] text-muted">바뀐 값은 [이력관리에서 다시 불러오기]를 눌러야 배차 목록에 들어갑니다.</p>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto text-[13px]">
              {[...byQuote(changes)].map(([q, list]) => {
                const st = stops.find((x) => x.orders.some((o) => o.quoteNo === q));
                let where: string | null = null;
                for (const v of routed ?? []) {
                  const i = st ? v.stops.findIndex((x) => x.stopId === st.id) : -1;
                  if (i >= 0) where = `${v.driverName ?? v.id} ${v.tripNo ?? 1}노선 ${i + 1}번째`;
                }
                const pull = list.some(mustPull);
                return (
                  <li key={q} className={`rounded-lg border px-3 py-2 ${where ? "border-[#f3b4b4] bg-[#fdecec]" : "border-line"}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="text-ink">{list[0].apartment_name || st?.apartment || q}</b>
                      <span className={pull ? badge.blocked : badge.info}>{list[0].kind_label}</span>
                      <span className="text-[12px] text-muted">{where ? `🚚 이미 배차됨 · ${where}` : st ? "배차 화면에 있음" : "배차 화면에 없음"}</span>
                      <span className="ml-auto flex gap-1">
                        {where && st && pull && (
                          <button
                            type="button"
                            className={btn.small}
                            disabled={editing}
                            onClick={() => {
                              const next = withStopDate(dates, [st], null);
                              setDates(next);
                              saveConfirmations(next);
                              void pullOut([st.id]);
                            }}
                          >
                            노선에서 빼기
                          </button>
                        )}
                        <button type="button" className={btn.small} disabled={changesBusy} onClick={() => void ackChanges(list.map((c) => c.id))}>
                          확인
                        </button>
                      </span>
                    </div>
                    {list.map((c) => (
                      <div key={c.id} className="mt-0.5 text-[12.5px] text-ink">
                        <span className="text-faint tabular-nums">{c.created_at.slice(5, 16).replace("T", " ").replace("-", "/")}</span> {changeText(c)}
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
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2 text-[13px] text-amber-900">
          <span>📮 이력관리에서 바뀐 내용 {changes.length}건이 아직 확인 전입니다.</span>
          <button type="button" className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700" onClick={() => setChangesOpen(true)}>
            보기
          </button>
        </div>
      )}
      {popup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="이미 배차된 건이 바뀜">
          <div className="w-full max-w-[560px] rounded-xl bg-white p-5 shadow-xl">
            <h2 className="mb-3 text-[16px] font-bold text-[#b42318]">🚨 이미 배차된 건이 바뀌었습니다</h2>
            <ul className="flex flex-col gap-2 text-[13px]">
              {popup.rows.map((r) => (
                <li key={r.quoteNo} className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${r.dateMoved && !r.done ? "border-[#f3b4b4] bg-[#fdecec]" : "border-line"}`}>
                  <div className="min-w-0 flex-1">
                    <b className="text-ink">{r.apt}</b> <span className="text-muted">· {r.inRoute?.label ?? r.inLock?.label}</span>
                    <div className="text-[12.5px] text-ink">{r.what}</div>
                  </div>
                  {r.done ? (
                    <span className={badge.ok}>{r.done}</span>
                  ) : r.dateMoved && r.inRoute ? (
                    <button type="button" className={btn.primary} disabled={editing} onClick={() => void pullOut([r.stopId])}>
                      노선에서 빼기
                    </button>
                  ) : r.dateMoved && r.inLock ? (
                    <button type="button" className={btn.primary} onClick={() => unlockOther(r)}>
                      확정 풀기
                    </button>
                  ) : (
                    <span className={badge.neutral}>노선은 그대로</span>
                  )}
                </li>
              ))}
              {popup.links.map((l) => (
                <li key={`${l.tripId}-${l.quoteNo}`} className="rounded-lg border border-[#f3b4b4] bg-[#fdecec] px-3 py-2">
                  <b className="text-ink">{l.apt}</b> <span className="text-muted">· 기사 링크 보냄 ({md(l.date)} {l.driver})</span>
                  <div className="text-[12.5px] text-ink">기사님 화면은 저절로 바뀌지 않습니다. 배차 결과 위 진행 줄에서 [바뀐 노선 다시 보내기]를 누르세요.</div>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              {popup.rows.filter((r) => r.dateMoved && r.inRoute && !r.done).length > 1 && (
                <button type="button" className={btn.primary} disabled={editing} onClick={() => void pullOut(popup.rows.filter((r) => r.dateMoved && r.inRoute && !r.done).map((r) => r.stopId))}>
                  모두 노선에서 빼기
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
      {excelAsk && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true" aria-label="엑셀 쓰는 방법">
          <div className="w-full max-w-[440px] rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-[15px] font-extrabold text-ink">엑셀을 어떻게 쓸까요?</h3>
            <p className="mt-1 text-[12.5px] text-muted">📄 {excelAsk.name}</p>
            <ul className="mt-3 flex flex-col gap-1.5 text-[13px] text-ink">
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
      {outside && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-2 text-[13px] text-amber-900">
          <span>⚠ 다른 곳에서 납품 일정이 {outside.count}건 바뀌었습니다.</span>
          <button type="button" className="rounded-md bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700" onClick={() => takeOutside()}>
            새로고침
          </button>
        </div>
      )}
      {/* 배차 날짜 (기본 내일) + 접수내역 엑셀 */}
      <section className="rounded-xl border border-line bg-white px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <b className="mr-1 text-[14px] text-ink">배차 날짜</b>
          <DateField
            className="rounded-md border border-line px-2 py-1 text-[13px]"
            value={deliveryDate}
            min={today}
            onChange={(e) => {
              if (e.target.value) {
                setDeliveryDate(e.target.value);
                setError(null);
                resetResult();
              }
            }}
            aria-label="배차 날짜"
          />
          <span
            className={`order-last ${dbState === "ok" && !dbError ? badge.ok : dbState === "loading" ? badge.neutral : badge.differ}`}
            title={dbError ?? "배송일·약속 시간·확정 노선·기사 목록을 견적번호로 DB 에 저장합니다. 엑셀 내용과 경로는 저장하지 않습니다."}
          >
            {dbState === "loading" ? "DB 불러오는 중" : dbState === "off" ? "DB 연결 안 됨 · 이 브라우저에만 저장" : dbError ? "DB 저장 실패 · 다시 시도 중" : dbSaving ? "DB 저장 중…" : "DB 저장됨"}
          </span>
          <span className="text-[13px] font-semibold text-ink">({weekday})</span>
          {sheet && !loading && currentTab && statusBadge(currentTab) && (
            <span className={statusBadge(currentTab)!.cls}>{statusBadge(currentTab)!.text}</span>
          )}
          {/* 접수내역 엑셀 (배차 날짜 오른쪽) */}
          <span className="ml-3 flex flex-wrap items-center gap-2">
          {excelButton("엑셀 올리기", btn.secondary)}
          {/* 이력관리 새로고침 (엑셀만 보는 중에는 숨김: 위 보기 칸의 '이력관리'로 돌아간다) */}
          {sheet?.source !== "excel" && (
            <button type="button" className={btn.secondary} disabled={!deliveryDate || !!busy || geocoding} onClick={() => void onHistory()}>
              {!sheet ? "이력관리에서 불러오기" : "이력관리 새로고침"}
            </button>
          )}
          {/* 엑셀을 올린 뒤: 다시 올리지 않고 바꿔 보기 */}
          {excelFile && sheet && (
            <span className="inline-flex overflow-hidden rounded-lg border border-line text-[13px] font-semibold" role="group" aria-label="보기" title={`엑셀: ${excelFile.name}`}>
              {(
                [
                  { v: "history", label: "이력관리" },
                  { v: "excel", label: "엑셀" },
                  { v: "merged", label: "합쳐 보기" },
                ] as const
              ).map((o, i) => (
                <button
                  key={o.v}
                  type="button"
                  aria-pressed={sheet.source === o.v}
                  disabled={!!busy || geocoding || (o.v === "merged" && !historyBase.current)}
                  onClick={() => sheet.source !== o.v && void showView(o.v)}
                  className={`cursor-pointer px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 ${i > 0 ? "border-l border-line" : ""} ${
                    sheet.source === o.v ? "bg-brand-navy text-white" : "bg-white text-ink hover:bg-canvas"
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </span>
          )}
          </span>
          {/* 지금 자료 상태 (오른쪽 끝) */}
          {sheet && (
            <span className="ml-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
              <span
                title={
                  sheet.source === "history"
                    ? "이력관리 DB 에서 불러옴 (들어올 때마다 최신)"
                    : sheet.merge
                      ? `${sheet.fileName} · 같은 견적번호는 이력관리 내용을 씀 · 엑셀 ${sheet.merge.skipped}줄은 이미 있음`
                      : sheet.fileName
                }
              >
                {sheet.source === "history" ? "이력관리" : sheet.source === "excel" ? "엑셀" : `이력관리 + 엑셀 ${sheet.merge?.added ?? 0}건`}
              </span>
              {!loading && issueStops.length > 0 && (
                <>
                  <span className="text-faint">·</span>
                  <button
                    type="button"
                    className="cursor-pointer font-semibold text-[#b42318] underline underline-offset-2"
                    onClick={() => {
                      setIssueAll(true);
                      setTab("issues");
                    }}
                  >
                    확인 필요 {issueStops.length}곳
                  </button>
                </>
              )}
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
          {sheet && !loading && otherTabs.length > 0 && (
            <span className="ml-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
              날짜 목록:
              {listTabs.map((d) => {
                const st = statusBadge(d);
                if (d.date === deliveryDate)
                  return (
                    <span key={d.date} className="inline-flex items-center gap-1 rounded-md bg-brand-navy px-2 py-0.5 font-semibold text-white" title="지금 보는 날짜">
                      {md(d.date)}({weekdayName(d.date)}) {d.count}곳 · 지금
                    </span>
                  );
                return (
                  <span key={d.date} className="group relative inline-flex items-center gap-1 pr-2">
                    <button
                      type="button"
                      className={`cursor-pointer rounded font-semibold text-ink underline decoration-line underline-offset-2 hover:text-brand-navy ${
                        flashDate === d.date ? "animate-pulse bg-brand-sky-pale px-1 ring-2 ring-brand-sky" : ""
                      }`}
                      onClick={() => {
                        setDeliveryDate(d.date);
                        resetResult();
                      }}
                      title={`${dayLabel(d.date)} 목록 보기`}
                    >
                      {md(d.date)}({weekdayName(d.date)}) {d.count}곳
                    </button>
                    {st && <span className={st.cls}>{st.text}</span>}
                    {/* 마우스를 올리면 그 날 목록 살짝 보기 (지금 날짜는 그대로) */}
                    <span className="invisible absolute top-full left-0 z-30 pt-1 opacity-0 transition-opacity group-hover:visible group-hover:opacity-100">
                      <span className="block w-[280px] rounded-xl border border-line bg-white p-3 text-[12.5px] text-ink shadow-[0_8px_24px_rgba(16,24,40,0.14)]">
                        <b className="mb-1.5 block text-[13px]">
                          {dayLabel(d.date)} 배차 목록 · {d.count}곳 · {formatKg(d.list.reduce((n, x) => n + x.weightKg, 0))}
                        </b>
                        <span className="block max-h-[220px] overflow-y-auto">
                          {d.list.map((x) => (
                            <span key={x.id} className="flex justify-between gap-2 border-t border-line-soft py-1 first:border-t-0">
                              <span className="truncate">{x.apartment}</span>
                              <span className="shrink-0 text-muted tabular-nums">{formatKg(x.weightKg)}</span>
                            </span>
                          ))}
                        </span>
                        <span className="mt-1.5 block text-[11.5px] text-faint">눌러야 이 날짜 화면으로 바뀝니다</span>
                      </span>
                    </span>
                    {d.status !== "past" && (
                      <button
                        type="button"
                        className={hoverX}
                        onClick={() => {
                          if (window.confirm(`${dayLabel(d.date)} 목록 ${d.count}곳을 비우고 대기 목록으로 돌릴까요?`)) setDateFor(d.list, null);
                        }}
                        aria-label={`${dayLabel(d.date)} 목록 비우기`}
                        title="이 날짜 목록 비우기 (대기 목록으로)"
                      >
                        ✕
                      </button>
                    )}
                    {d.status === "past" && (
                      <button
                        type="button"
                        className={btn.small}
                        onClick={() => {
                          if (window.confirm(`${dayLabel(d.date)}에 남은 ${d.count}곳을 대기 목록으로 돌릴까요?`)) setDateFor(d.list, null);
                        }}
                      >
                        대기로 돌리기
                      </button>
                    )}
                  </span>
                );
              })}
            </span>
          )}
        </div>
        {busy && (
          <p className="mt-2 text-[13px] font-semibold text-brand-navy">
            {busy} {elapsed}
          </p>
        )}
        {error && <p className="mt-2 text-[13px] font-semibold text-[#b42318]">{error}</p>}
        {diffOpen && sheet?.merge && (
          <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-line text-[12.5px]">
            <p className="border-b border-line bg-[#fff8e6] px-2 py-1.5 text-[12px] text-[#8a5a00]">
              같은 견적은 이력관리 내용을 씁니다. 엑셀이 맞으면 이력관리에서 고친 뒤 [이력관리 새로고침]을 누르세요 (엑셀은 다시 합쳐집니다).
            </p>
            <table className="w-full border-collapse">
              <thead className="sticky top-0 bg-canvas text-left text-[11.5px] text-muted">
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
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] empty:hidden">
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
            {sheet.missingColumns.length > 0 && <span className="text-[#b42318]">못 찾은 칸: {sheet.missingColumns.join(", ")}</span>}
            {geo?.apiError && <span className="text-[#b42318]">{geo.apiError}</span>}
          </div>
        )}
      </section>


      {(
        <>
          {/* 탭: 자료를 불러오기 전에도 늘 보인다 */}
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

          {tab === "list" && !sheet && (
            <div className="rounded-xl border border-dashed border-line bg-white px-6 py-12 text-center text-[13px] leading-relaxed text-muted">
              {busy || (dbState === "loading" && !autoLoaded.current) ? (
                <b className="text-[14px] text-brand-navy">{dayLabel(deliveryDate)} 배차 · 이력관리에서 불러오는 중… {elapsed}</b>
              ) : (
                <>
                  <b className="text-[14px] text-ink">{dayLabel(deliveryDate)} 배차할 접수 내역을 불러오세요</b>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <button type="button" className={`${btn.primary} px-5 py-3`} disabled={!deliveryDate} onClick={() => void onHistory()}>
                      이력관리에서 불러오기
                      <span className="block text-[11.5px] font-normal opacity-80">추천 · 최신 접수 그대로</span>
                    </button>
                    {excelButton(
                      <>
                        엑셀 올리기
                        <span className="block text-[11.5px] font-normal text-muted">구글 시트 접수내역 파일</span>
                      </>,
                      `${btn.secondary} px-5 py-3`,
                    )}
                  </div>
                </>
              )}
              <div className="mt-4 text-faint">출발지: {DEPOT.name} ({DEPOT.address})</div>
            </div>
          )}
          {tab === "list" && sheet && (
            <>
              <ListBuilder
                waiting={listLoading ? [] : waiting}
                picked={listLoading ? [] : [...chosen, ...datedPending, ...datedIssueStops]}
                pendingOf={pendingOf}
                date={deliveryDate}
                dateLabel={dayLabel(deliveryDate)}
                checks={checks}
                urgency={urgency}
                orderDateOf={(s) => orderDate[s.id] ?? ""}
                orderBasis={orderBasis}
                locked={listLoading}
                noDate={!deliveryDate}
                onAdd={(list) => deliveryDate && setDateFor(list, deliveryDate)}
                onRemove={(list) => setDateFor(list, null)}
                onUnloadChange={setUnload}
                onWindowChange={setWindow}
                onContactChange={setContact}
                onDateChange={moveStopDate}
                minDate={today}
                onOpenIssues={() => {
                  setIssueAll(false);
                  setTab("issues");
                }}
              />
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-5 py-3">
                <span className="text-[13.5px]">
                  <b>{dayLabel(deliveryDate)}</b> 배차 목록 <b>{chosen.length}곳 · {formatKg(chosenKg)}</b>
                </span>
                {datedIssueStops.length > 0 && (
                  <button
                    type="button"
                    className={`${badge.issue} cursor-pointer underline`}
                    onClick={() => {
                      setIssueAll(false);
                      setTab("issues");
                    }}
                  >
                    확인 필요 {datedIssueStops.length}곳 (고쳐야 배차에 들어감)
                  </button>
                )}
                <button type="button" className={`${btn.primary} ml-auto`} disabled={!deliveryDate || chosen.length === 0 || geocoding} onClick={openPlan}>
                  다음: 배차 계획 →
                </button>
              </div>
            </>
          )}

          {tab === "plan" && datedPending.length > 0 && (
            <p className="rounded-lg border border-line bg-white px-4 py-2 text-[12.5px] text-muted">
              {datedPending.length}곳은 아직 불러오는 중입니다. 끝나면 배차 계획에 들어갑니다.
            </p>
          )}
          {tab === "plan" && chosen.length === 0 && (
            <p className="rounded-xl border border-dashed border-line bg-white px-5 py-10 text-center text-[13px] text-muted">
              {dayLabel(deliveryDate)} 배차 목록이 비어 있습니다.
            </p>
          )}
          {tab === "plan" && chosen.length > 0 && !plan && (
            <div className="rounded-xl border border-dashed border-line bg-white px-5 py-10 text-center text-[13px] text-muted">
              {travelProgress ? (
                <b className="text-brand-navy">{travelProgress}</b>
              ) : (
                <button type="button" className={btn.primary} onClick={() => void loadTravel(chosen)}>
                  계획 보기
                </button>
              )}
            </div>
          )}
          {tab === "plan" && plan && travel && (
            <p className="-mb-2 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              {travel.live ? (
                <>
                  <span className={badge.ok} title={`${travel.service}. 시간은 도로 거리를 평균 속도로 나눈 어림 (교통 상황과 상관없음)`}>
                    도로 거리 기준
                  </span>
                  {travel.failed > 0 && <span className={badge.differ}>{travel.failed}구간 직선 어림</span>}
                  {travel.error && <span className="text-[#b42318]">{travel.error}</span>}
                </>
              ) : (
                <span className={badge.neutral} title="TMAP 키가 없어 직선 거리 × 1.5배로 어림">
                  직선 거리 어림
                </span>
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
              onEmploymentChange={setEmployment}
              onAutoFit={autoFitDrivers}
              autoFit={driversTouchedOn !== deliveryDate}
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
              reloadMin={reloadMin}
              onReloadMin={setReloadMin}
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
            <p className="rounded-xl border border-dashed border-line bg-white px-5 py-10 text-center text-[13px] text-muted">
              아직 배차 결과가 없습니다.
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
                {routed.some((v) => v.locked) && (
                  <button
                    type="button"
                    className={`${onlyLocked ? badge.info : badge.ok} cursor-pointer`}
                    onClick={() => setOnlyLocked(!onlyLocked)}
                    title="누르면 확정 노선만 보기 / 전체 보기"
                  >
                    확정 노선 {routed.filter((v) => v.locked).length}개 {onlyLocked ? "· 전체 보기" : "· 확정만 보기"}
                  </button>
                )}
                {lateStops > 0 && <span className={badge.blocked}>희망 시간 못 맞춤 {lateStops}곳</span>}
                <span className={badge.neutral}>{routeService}</span>
                {routed.some((v) => v.error) && <span className={badge.differ}>일부 노선 길찾기 실패 → 직선 추정</span>}
                {saving && (saving.vehicles > 0 || saving.km > 0) && (
                  <span className={badge.ok} title="창고에서 먼 곳부터 채우는 기본 방식과 비교 (직선 거리 기준)">
                    동선 최적화: 노선 {saving.vehicles}개 · {saving.km}km 줄임
                  </span>
                )}
              </h2>
              {progress && <SendBar progress={progress} sending={sending} adminHref={`/quote/delivery/admin?date=${deliveryDate}`} onLockAll={lockAll} onSend={() => void sendAll()} />}
              {notice && (
                <p className="mb-3 flex items-center gap-2 rounded-lg border border-[#b7e0c4] bg-[#e6f6ec] px-4 py-2 text-[12.5px] text-[#1e7a3c]">
                  {notice}
                  <button type="button" className="ml-auto cursor-pointer text-[#1e7a3c]" onClick={() => setNotice(null)} aria-label="안내 닫기">
                    ✕
                  </button>
                </p>
              )}
              {addedDrivers > 0 && (
                <p className="mb-3 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-[12.5px] text-[#8a5a00]">
                  기사가 모자라 <b>추가 기사 {addedDrivers}명</b>으로 배정함
                </p>
              )}
              {lockDropped > 0 && (
                <p className="mb-3 rounded-lg border border-[#f5d48a] bg-[#fff8e6] px-4 py-2 text-[12.5px] text-[#8a5a00]">
                  배송지가 빠져 확정을 푼 노선 {lockDropped}개
                </p>
              )}
              {unassigned.length > 0 && (
                <div className="mb-3 rounded-lg border border-[#f3b4b4] bg-[#fdecec] px-4 py-3 text-[13px] text-[#8f1d1d]">
                  <b>못 보낸 노선 {unassigned.length}개</b>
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
                flagOf={(id) => flags[id]}
                onPullOut={(id) => void pullOut([id])}
                onKeepFlag={keepFlag}
                onToggleLock={toggleLock}
                onReorder={reorderStop}
                onMove={moveStop}
                onReassign={reassign}
                onAddStop={addStop}
                candidatesFor={candidatesFor}
                drivers={drivers}
                onlyLocked={onlyLocked}
                editing={editing}
                approved={approved}
                endMin={toMinutes(endTime)}
                onWindowChange={setWindowInResult}
                onReplanTrip={replanTrip}
              />
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-canvas px-4 py-3">
                {!realSend && (
                  <>
                    <span className={badge.differ}>모의 발송</span>
                    <span className="text-[13px] text-muted">기사 링크는 기록만 하고 실제로 보내지 않습니다. 아파트 안내와 창고 팩스도 보내지 않습니다.</span>
                  </>
                )}
                {approved && (
                  <span className="ml-auto flex flex-wrap items-center gap-2">
                    <button type="button" className={btn.secondary} onClick={() => printReleaseOrders(routed)}>
                      출고지시서 전체 출력
                    </button>
                    {focusId && (
                      <button type="button" className={btn.secondary} onClick={() => printReleaseOrders(routed.filter((v) => v.id === focusId))}>
                        {focusId}만 출력
                      </button>
                    )}
                    <button type="button" className={btn.small} onClick={() => setApproved(false)} title="보낸 노선을 고치면 진행 줄에서 다시 보낸다">
                      노선 다시 고치기
                    </button>
                  </span>
                )}
              </div>
            </section>
          )}


          {tab === "issues" && (
            <section className="rounded-xl border border-line bg-white px-5 py-[18px]">
              <h2 className={sectionTitle}>
                확인 필요
                <span className={issueList.length ? badge.issue : badge.ok}>{issueList.length}곳</span>
                <span className="ml-auto flex gap-1 text-[12.5px] font-semibold" role="group" aria-label="확인 필요 범위">
                  {[
                    { all: false, label: `${dayLabel(deliveryDate)} 배차 목록 ${datedIssueStops.length}` },
                    { all: true, label: `전체 보기 ${issueStops.length}` },
                  ].map((o) => (
                    <button
                      key={String(o.all)}
                      type="button"
                      onClick={() => {
                        setIssueAll(o.all);
                        setIssueRegion("");
                      }}
                      className={`cursor-pointer rounded-full border px-3 py-1 ${issueAll === o.all ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink hover:border-brand-sky"}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </span>
              </h2>
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="확인 필요 권역">
                {[{ id: "", name: "전체", color: "" }, ...REGIONS, { id: "none", name: "권역 모름", color: "#adb5bd" }].map((r) => {
                  const n = r.id === "" ? issueList.length : issueList.filter((s) => (r.id === "none" ? !s.regionId || !REGION_BY_ID[s.regionId] : s.regionId === r.id)).length;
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
              {loading && <p className="py-10 text-center text-[13px] text-muted">주소 확인 중…</p>}
              <IssueTable
                stops={loading ? [] : issueList.filter((s) =>
                  !issueRegion ? true : issueRegion === "none" ? !s.regionId || !REGION_BY_ID[s.regionId] : s.regionId === issueRegion,
                )}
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
