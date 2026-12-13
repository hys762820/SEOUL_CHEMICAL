"use server";

import { requireAllowedUser } from "@/lib/auth/session";
import { getSender } from "@/lib/adapters/sender";
import { getGeocoder } from "./_adapters/geocode";
import { kakaoPlaceSearch } from "./_adapters/geocode/kakao";
import { pickPlace, placeQueries } from "./_lib/place";
import { estimateRoute, getRouteProvider, getTmapKey, getTravelProvider, MANY_CHUNK, MANY_RADIUS_M } from "./_adapters/route";
import { isTmapQuotaError, tmapPassTrip, tmapTruckTrip, truckSpecOf } from "./_adapters/route/tmap";
import { distanceM } from "./_lib/dispatch";
import { DEPOT } from "./_lib/regions";
import { parseReceiptWorkbook, type ParsedSheet } from "./_lib/excel";
import { readHistoryRows } from "./_lib/history-db";
import { modeMismatch, readMode, type DeliveryMode } from "./_lib/sample-mode";
import { deleteDraft, listDrafts, readDraft, readLatestSettings, writeDraft, type Draft, type DraftInfo, type DraftResult, type DraftSettings } from "./_lib/draft-db";
import { deleteMyExcel, myExcelStamp, readMyExcel, saveMyExcel, setMyExcelView, type ExcelView, type MyExcel } from "./_lib/excel-db";
import { readLockRows, writeLockRows } from "./_lib/lock-rows-db";
import { readFreight, writeFreight } from "./_lib/freight-db";
import { readLineDepots, writeLineDepots } from "./_lib/line-depots-db";
import type { LastDepots, LineAuto, LineDepotChange, LineDepots } from "./_lib/line-depots";
import { readPlaceSetting, writePlaceSetting } from "./_lib/place-check-db";
import type { PlaceSetting } from "./_lib/place-check";
import { readDepots, removeDepotRow, writeDepot } from "./_lib/depot-db";
import type { Depot } from "./_lib/depots";
import type { LockRows } from "./_lib/lock-rows";
import { liveStops } from "./_lib/locks";
import { ackChanges, listChanges } from "./_lib/changes-db";
import type { DeliveryChange } from "./_lib/changes";
import { addressCandidates } from "./_lib/address";
import { incheonAlternatives, regionFromAdmin, regionFromText } from "./_lib/regions";
import type { LatLng, Leg } from "./_lib/types";
import { checkAllServices } from "./_adapters/billing/health";
import type { HealthSnapshot } from "./_lib/billing";
import { deleteDriver, readDrivers, readStore, upsertDriver, writeStore } from "./_lib/store-db";
import type { Driver } from "./_lib/fleet";
import type { TruckSize } from "./_lib/drivers";
import type { StoreChanges, StoreSnapshot } from "./_lib/store";

// 배차 화면이 부르는 서버 작업. 주소는 처리만 하고 저장하지 않는다.
// 올린 엑셀은 읽어 낸 내용만 계정별로 1개 기억한다 (quote_delivery_excel, [엑셀 지우기] 또는 30일 안 쓰면 지움).

/** 서버 액션으로 보낼 수 있는 파일 크기는 기본 1MB 다. 접수내역 파일은 약 130KB. */
const MAX_FILE_BYTES = 1024 * 1024;

/** 엑셀 읽기 + 내 계정에 기억 (다른 컴퓨터·새로고침에서 다시 올리지 않게). 기억 못 해도 읽은 내용은 돌려준다 */
export async function parseUpload(form: FormData): Promise<(ParsedSheet & { savedAt: number | null; saveError?: string }) | { error: string }> {
  const user = await requireAllowedUser();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "파일을 골라 주세요." };
  if (!/\.xlsx$/i.test(file.name)) return { error: "엑셀(.xlsx) 파일만 올릴 수 있습니다. 구글 시트는 [파일 → 다운로드 → Microsoft Excel]로 받으세요." };
  if (file.size > MAX_FILE_BYTES) return { error: "파일이 1MB 를 넘습니다. 필요한 기간만 남겨 다시 올려 주세요." };
  let sheet: ParsedSheet;
  try {
    sheet = await parseReceiptWorkbook(await file.arrayBuffer());
  } catch (e) {
    return { error: e instanceof Error ? e.message : "엑셀을 읽지 못했습니다." };
  }
  const view: ExcelView = form.get("view") === "merged" ? "merged" : "excel";
  try {
    return { ...sheet, savedAt: await saveMyExcel(user.email, file.name, sheet, view) };
  } catch (e) {
    return { ...sheet, savedAt: null, saveError: e instanceof Error ? e.message : "저장 실패" };
  }
}

/** 내가 마지막에 올린 엑셀 (없으면 null). 30일 넘게 안 쓴 엑셀은 이때 지운다 */
export async function loadMyExcel(): Promise<{ ok: true; excel: MyExcel | null } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    return { ok: true, excel: await readMyExcel(user.email) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "엑셀을 읽지 못했습니다" };
  }
}

/** 엑셀로 확정한 곳의 엑셀 줄 (다른 보기에서도 확정 운행을 보여 주려고, `_lib/lock-rows.ts`) */
export async function loadLockRows(): Promise<{ ok: true; rows: LockRows } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, rows: await readLockRows() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "확정 엑셀 줄을 읽지 못했습니다" };
  }
}

/** 확정 운행에 든 엑셀 줄 남기기 (바뀐 것만 보냄) */
export async function saveLockRows(rows: LockRows, mode?: DeliveryMode): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    const wrong = await modeMismatch(mode);
    if (wrong) return { ok: false, error: wrong };
    await writeLockRows(rows, user.email);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "확정 엑셀 줄을 저장하지 못했습니다" };
  }
}

/** 내 엑셀이 언제 올라갔는지 (다른 컴퓨터에서 바꾸거나 지웠는지 볼 때). 못 읽으면 undefined */
export async function checkMyExcel(): Promise<number | null | undefined> {
  const user = await requireAllowedUser();
  return myExcelStamp(user.email).catch(() => undefined);
}

export async function saveMyExcelView(view: ExcelView): Promise<void> {
  const user = await requireAllowedUser();
  await setMyExcelView(user.email, view === "merged" ? "merged" : "excel").catch(() => undefined);
}

export async function clearMyExcel(): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    await deleteMyExcel(user.email);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "지우지 못했습니다" };
  }
}

/** [이력관리에서 불러오기]: 접수 DB 의 발주된 건을 엑셀과 같은 모양으로 (읽기만) */
export async function loadHistory(): Promise<(ParsedSheet & { receipts: number }) | { error: string }> {
  await requireAllowedUser();
  try {
    const r = await readHistoryRows();
    return { sheetName: "이력관리", rows: r.rows, receipts: r.receipts, hasOrderedMarks: false, missingColumns: [], deliveryDateColumn: null, timeColumn: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "이력관리를 읽지 못했습니다." };
  }
}

/** 이력관리 → 배차 변경 알림 (읽지 않은 것). 안 되면 빈 목록 */
export async function loadChanges(): Promise<{ ok: true; list: DeliveryChange[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, list: await listChanges() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "변경 알림을 읽지 못했습니다" };
  }
}

/** 변경 알림 [확인] (이력관리에 '배차 확인함'으로 보임) */
export async function confirmChanges(ids: number[]): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  const list = (Array.isArray(ids) ? ids : []).filter((x) => Number.isSafeInteger(x) && x > 0).slice(0, 500);
  if (!list.length) return { ok: true, count: 0 };
  try {
    return { ok: true, count: await ackChanges(list, user.email) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "확인 처리를 하지 못했습니다" };
  }
}

export type GeocodeItem = {
  address: string;
  coord: LatLng | null;
  regionId: string | null;
  /** 서비스가 찾은 주소 (다르게 적혀 있으면 확인용) */
  matched: string | null;
  error?: string;
};

export type GeocodeBatch = {
  service: string;
  storable: boolean;
  items: GeocodeItem[];
};

async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/** 주소 여러 개를 좌표로 바꾼다. 못 찾으면 인천 구 옛/새 이름으로 한 번 더 찾는다. */
/**
 * 주소가 없는 곳: 업체·단지 이름 + 적힌 지역으로 카카오 장소 검색을 해서 도로명주소 후보를 준다.
 * 지역(시·군·구)이 맞는 곳만 고른다. 화면에서 담당자가 보고 [반영]해야 쓰인다.
 */
export async function findPlaceAddress(name: string, area: string): Promise<{ placeName: string; roadAddress: string; sido: string; sgg: string } | null> {
  await requireAllowedUser();
  const key = process.env.KAKAO_REST_KEY?.trim();
  const queries = placeQueries(name);
  if (!key || queries.length === 0) return null;
  const areaShort = area.split(/\s+/).filter((w) => /(시|군|구)$/.test(w)).join(" ");
  try {
    // 업체명 → 괄호 안 장소 이름 순서로, 지역을 붙여서 먼저 찾고 없으면 이름만으로
    for (const q of queries) {
      let hits = await kakaoPlaceSearch(key, `${areaShort} ${q}`.trim());
      if (hits.length === 0 && areaShort) hits = await kakaoPlaceSearch(key, q);
      const hit = pickPlace(hits, area);
      if (hit) return { placeName: hit.placeName, roadAddress: hit.roadAddress || hit.address, sido: hit.sido, sgg: hit.sgg };
    }
    return null;
  } catch {
    return null;
  }
}

// 주소 → 위치 결과를 서버 메모리에 잠깐(12시간) 둔다. 새로고침할 때마다 같은 주소를 카카오에 다시 묻지 않게.
// DB·파일에는 저장하지 않는다 (카카오 결과는 저장 금지). 서버가 다시 켜지면 비워진다.
const GEO_TTL_MS = 12 * 60 * 60 * 1000;
const GEO_MAX = 5000;
const geoMemo = new Map<string, { at: number; item: GeocodeItem; service: string }>();

export async function geocodeAddresses(addresses: string[]): Promise<GeocodeBatch> {
  await requireAllowedUser();
  const geocoder = getGeocoder();
  const now = Date.now();
  const list = addresses.slice(0, 200);
  const hit = new Map<string, GeocodeItem>();
  for (const a of list) {
    const m = geoMemo.get(a);
    if (m && m.service === geocoder.name && now - m.at < GEO_TTL_MS) hit.set(a, m.item);
  }
  const fresh = await geocodeFresh(geocoder, list.filter((a) => !hit.has(a)));
  for (const item of fresh) {
    // 오류(시간 초과 등)는 두지 않는다. 못 찾음(null)은 둔다
    if (item.error) continue;
    if (geoMemo.size >= GEO_MAX) geoMemo.delete(geoMemo.keys().next().value!);
    geoMemo.set(item.address, { at: now, item, service: geocoder.name });
  }
  const byAddr = new Map([...hit, ...fresh.map((x) => [x.address, x] as const)]);
  return { service: geocoder.name, storable: geocoder.storable, items: list.map((a) => byAddr.get(a)!) };
}

async function geocodeFresh(geocoder: ReturnType<typeof getGeocoder>, addresses: string[]): Promise<GeocodeItem[]> {
  return pool(addresses, 4, async (address): Promise<GeocodeItem> => {
    try {
      const queries = [...new Set(addressCandidates(address).flatMap((q) => [q, ...incheonAlternatives(q)]))];
      for (const q of queries) {
        const r = await geocoder.geocode(q);
        if (r) {
          return {
            address,
            coord: r.coord,
            regionId: regionFromAdmin(r.sido, r.sgg) ?? regionFromText(r.matched, address),
            matched: r.matched,
          };
        }
      }
      return { address, coord: null, regionId: null, matched: null };
    } catch (e) {
      return { address, coord: null, regionId: null, matched: null, error: e instanceof Error ? e.message : String(e) };
    }
  });
}

export type RouteRequest = {
  id: string;
  /** 창고, 배송지 …, 창고 */
  points: LatLng[];
  /** 배송지 id (points 의 가운데와 같은 순서). TMAP 화물차 경로에 쓴다 */
  stopIds?: string[];
  /** 차 톤수(kg) → 화물차 크기 */
  capacityKg?: number;
  /** 기사 관리에 적어 둔 차 높이·길이·총중량 (없으면 톤수 기본값) */
  truck?: TruckSize;
  /** 약속 시간이 있는 노선: 방문 순서를 바꾸지 않는다 */
  keepOrder?: boolean;
  /** 출발 예정 (ISO). TMAP 예측 교통에 쓴다 */
  startAt?: string;
};
export type RouteResponse = {
  id: string;
  legs: Leg[];
  path: [number, number][];
  /** tmap: 화물차 길, car: 승용차 길 (TMAP 화물차 한도가 다 떨어졌을 때), estimate: 직선 어림 */
  source: "tmap" | "car" | "estimate";
  /** TMAP 이 정한 방문 순서 (배송지 id) */
  order?: string[];
  error?: string;
  /** TMAP 하루 사용량이 떨어져 다른 길찾기로 받음 */
  quota?: boolean;
};

/**
 * 노선마다 창고 → 배송지 … → 창고 경로를 받는다. 실패한 노선은 직선 거리로 추정한다.
 * TMAP 키가 있으면 화물차 기준: 약속 시간이 없는 노선은 방문 순서까지 TMAP 이 정하고(경유지 순서 최적화),
 * 약속 시간이 있는 노선은 순서를 그대로 두고 경로만 받는다(다중 경유지).
 */
export async function routeVehicles(requests: RouteRequest[]): Promise<{ service: string; routes: RouteResponse[] }> {
  await requireAllowedUser();
  const tmap = getTmapKey();
  if (tmap) {
    const routes = await pool(requests, 3, async (req): Promise<RouteResponse> => {
      const ids = req.stopIds ?? [];
      const mid = req.points.slice(1, -1);
      if (ids.length !== mid.length || mid.length === 0) {
        const r = await estimateRoute.route(req.points);
        return { id: req.id, ...r, source: "estimate", error: "배송지 정보 없음" };
      }
      const truck = truckSpecOf(req.capacityKg ?? 5000, req.truck);
      const stops = ids.map((id, i) => ({ id, coord: mid[i] }));
      // TMAP 은 상품마다 하루 한도가 따로다. 한도가 떨어지면 다음 것으로:
      // 순서 최적화(교통 예측) → 다중 경유지(순서 그대로 · 교통 예측) → 화물차 경로 안내 → 승용차 경로 안내 → 직선 어림
      let quota = false;
      let error = "";
      const fail = (e: unknown) => {
        quota ||= isTmapQuotaError(e);
        error ||= e instanceof Error ? e.message : String(e);
      };
      const tries: [boolean, () => Promise<{ legs: Leg[]; path: [number, number][]; order?: string[] }>, "tmap" | "car"][] = [
        [!req.keepOrder, () => tmapTruckTrip(tmap, req.points[0], stops, true, { truck, startTime: req.startAt }), "tmap"],
        [true, () => tmapTruckTrip(tmap, req.points[0], stops, false, { truck, startTime: req.startAt }), "tmap"],
        [true, () => tmapPassTrip(tmap, req.points, truck), "tmap"],
        [true, () => tmapPassTrip(tmap, req.points), "car"],
      ];
      for (const [use, run, source] of tries) {
        if (!use) continue;
        try {
          const r = await run();
          return { id: req.id, legs: r.legs, path: r.path, order: r.order, source, ...(quota ? { quota, error } : {}) };
        } catch (e) {
          fail(e);
          // 한도 말고 다른 실패(길 없음 등)는 다른 API 로 해도 같을 가능성이 커서 바로 어림으로
          if (!isTmapQuotaError(e)) break;
        }
      }
      const r = await estimateRoute.route(req.points);
      return { id: req.id, ...r, source: "estimate", error, ...(quota ? { quota } : {}) };
    });
    return { service: "TMAP 화물차 경로", routes };
  }
  const provider = getRouteProvider();
  const routes = await pool(requests, 4, async (req): Promise<RouteResponse> => {
    try {
      const r = await provider.route(req.points);
      return { id: req.id, ...r, source: "estimate" };
    } catch (e) {
      const r = await estimateRoute.route(req.points);
      return { id: req.id, ...r, source: "estimate", error: e instanceof Error ? e.message : String(e) };
    }
  });
  return { service: provider.name, routes };
}

export type TravelPair = [from: string, to: string, sec: number, m: number];
export type TravelResponse = { live: boolean; service: string; pairs: TravelPair[]; failed: number; error?: string };

/**
 * 배차 계획용 도로 거리표 (그날 고른 곳 전체를 한 번에. 권역으로 나누지 않고 가까운 곳끼리 묶으므로
 * 다른 권역 사이 거리도 필요하다). TMAP 은 30곳씩 나눠 모든 묶음 쌍을 부른다 (n곳이면 ceil((n+1)/30)² 번).
 * - 창고 ↔ 배송지: 자동차 길찾기로 한 곳씩 (창고 → 배송지 시간을 돌아오는 시간으로도 쓴다)
 * - 배송지 ↔ 배송지: 다중 목적지 길찾기로 한 곳에서 반경 10km 안의 다른 곳들을 한 번에
 * 못 받은 쌍은 화면에서 직선 거리로 어림한다. id "depot" 은 창고.
 */
export async function travelTimes(stops: { id: string; lat: number; lng: number }[], depotAt?: LatLng): Promise<TravelResponse> {
  await requireAllowedUser();
  // 기준 출발지 (1번째 출발지). 이상한 값이면 기본 창고
  const depot = depotAt && Number.isFinite(depotAt.lat) && Number.isFinite(depotAt.lng) && Math.abs(depotAt.lat) <= 90 && Math.abs(depotAt.lng) <= 180 ? { lat: depotAt.lat, lng: depotAt.lng } : DEPOT.coord;
  const provider = getTravelProvider();
  if (!provider) return { live: false, service: "직선 거리 어림", pairs: [], failed: 0 };
  const list = stops;
  // TMAP: 창고 + 배송지를 한 번에 (30곳씩)
  if (provider.matrix) {
    try {
      const r = await provider.matrix([{ id: "depot", ...depot }, ...list]);
      return { live: true, service: provider.name, pairs: r.pairs, failed: r.failed };
    } catch (e) {
      return { live: true, service: provider.name, pairs: [], failed: list.length, error: e instanceof Error ? e.message : String(e) };
    }
  }
  const pairs: TravelPair[] = [];
  let failed = 0;
  let error: string | undefined;
  const fail = (e: unknown) => {
    failed++;
    error ??= e instanceof Error ? e.message : String(e);
  };

  // 창고 → 배송지
  await pool(list, 4, async (s) => {
    try {
      const r = await provider.oneToOne(depot, s);
      if (r) pairs.push(["depot", s.id, r.sec, r.m], [s.id, "depot", r.sec, r.m]);
      else failed++;
    } catch (e) {
      fail(e);
    }
  });

  // 배송지 → 반경 안의 다른 배송지
  const jobs = list.flatMap((from) => {
    const near = list.filter((t) => t.id !== from.id && distanceM(from, t) < MANY_RADIUS_M * 0.95);
    const out: { from: typeof from; targets: typeof list }[] = [];
    for (let i = 0; i < near.length; i += MANY_CHUNK) out.push({ from, targets: near.slice(i, i + MANY_CHUNK) });
    return out;
  });
  await pool(jobs, 4, async ({ from, targets }) => {
    try {
      const got = await provider.oneToMany(from, targets);
      for (const [to, r] of got) pairs.push([from.id, to, r.sec, r.m]);
      failed += targets.length - got.size;
    } catch (e) {
      fail(e);
    }
  });
  return { live: true, service: provider.name, pairs, failed, error };
}

/** 배차 저장(배송일·약속 시간·확정 노선·기사 목록) 읽기. DB 가 안 되면 오류 문구를 돌려주고 화면은 브라우저 저장을 쓴다 */
export async function loadDeliveryStore(): Promise<{ ok: true; store: StoreSnapshot; mode: DeliveryMode } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    const [store, mode] = await Promise.all([readStore(), readMode()]);
    return { ok: true, store, mode };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "DB 를 읽지 못했습니다" };
  }
}

/**
 * 안전장치: 확정 노선에 든 견적의 배송일은 지우지 않는다 (같은 저장에서 그 날짜 확정 노선도 바꾸는 경우만 따른다).
 * 화면이 오래됐거나 잘못돼 배송일만 지우면 '확정한 노선에 들어 있던 곳이 없다'가 되므로 막는다.
 * 막은 것은 서버 기록에 남기고, 화면은 다음 확인 때 DB 값(배송일 그대로)을 다시 받는다.
 */
async function keepLockedDates(changes: StoreChanges, who: string): Promise<{ changes: StoreChanges; kept: Record<string, string> }> {
  if (!changes.dates.remove.length) return { changes, kept: {} };
  const now = await readStore();
  const locks = { ...now.locks, ...changes.locks };
  // [빼기]로 뺀 곳은 대기 목록으로 돌아간 곳이라 지워도 된다
  const locked = new Set(Object.values(locks).flatMap((list) => list.flatMap((l) => liveStops(l).flatMap((s) => s.keys))));
  const kept = changes.dates.remove.filter((k) => locked.has(k));
  if (!kept.length) return { changes, kept: {} };
  console.warn(`[배차] 확정 운행에 든 배송일 ${kept.length}건 지우기를 막음 (${who}): ${kept.slice(0, 10).join(", ")}`);
  return {
    changes: { ...changes, dates: { ...changes.dates, remove: changes.dates.remove.filter((k) => !locked.has(k)) } },
    kept: Object.fromEntries(kept.filter((k) => now.dates[k]).map((k) => [k, now.dates[k]])),
  };
}

/** 바뀐 것만 DB 에 쓴다 (견적번호 없는 줄은 쓰지 않음) */
/** kept: 확정 노선에 들어 있어 지우지 않고 남긴 배송일 (견적번호 → 날짜). 화면이 다시 넣는다 */
export async function saveDeliveryStore(changes: StoreChanges, mode?: DeliveryMode): Promise<{ ok: true; kept: Record<string, string> } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    const wrong = await modeMismatch(mode);
    if (wrong) return { ok: false, error: wrong };
    const safe = await keepLockedDates(changes, user.email);
    await writeStore(safe.changes, user.email);
    return { ok: true, kept: safe.kept };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "DB 에 저장하지 못했습니다" };
  }
}

/**
 * 출고지시서를 메일로 보낸다 (공용 발송 어댑터). REAL_SEND_ENABLED=true 가 아니면 모의 발송.
 * 본문 HTML은 화면에서 만든 출고지시서 표 그대로.
 */
export async function mailReleaseOrder(to: string, subject: string, html: string): Promise<{ ok: true; simulated: boolean } | { ok: false; error: string }> {
  await requireAllowedUser();
  return mailHtml(to, subject, html, "출고지시서");
}

/** 배차 이력 보고서를 메일로 (관리자 모드 [배차 이력] · 인쇄 · 보내기). REAL_SEND_ENABLED=true 가 아니면 모의 발송 */
export async function mailHistoryReport(to: string, subject: string, html: string): Promise<{ ok: true; simulated: boolean } | { ok: false; error: string }> {
  await requireAllowedUser();
  return mailHtml(to, subject, html, "배차 이력");
}

async function mailHtml(to: string, subject: string, html: string, what: string): Promise<{ ok: true; simulated: boolean } | { ok: false; error: string }> {
  const addr = String(to ?? "").trim();
  if (addr.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return { ok: false, error: "이메일 주소를 확인해 주세요." };
  if (!html || typeof html !== "string" || html.length > 3_000_000) return { ok: false, error: `보낼 ${what}가 없거나 너무 큽니다.` };
  const sender = getSender();
  try {
    const r = await sender.send({ channel: "mail", to: [addr], subject: String(subject ?? "").slice(0, 200), body: `${what}를 보냅니다. 본문의 표를 확인해 주세요.`, html });
    if (r.ok < 1) return { ok: false, error: "메일을 보내지 못했습니다. 주소를 확인하고 다시 보내 주세요." };
    return { ok: true, simulated: sender.simulated };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "메일을 보내지 못했습니다" };
  }
}

/** 운영 관리 → 기사 관리: 도착 위치 확인 기준 거리 (켜고 끄기는 기사님마다 · saveDriver) */
export async function loadPlaceSetting(): Promise<{ ok: true; setting: PlaceSetting } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, setting: await readPlaceSetting() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "설정을 읽지 못했습니다" };
  }
}

export async function savePlaceSetting(s: PlaceSetting): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    await writePlaceSetting({ km: Number(s?.km) }, user.email ?? "");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "설정을 저장하지 못했습니다" };
  }
}

/** 확정 목록: 그날 기사님별 운반비 총액 (truckId → 원) */
export async function loadFreight(date: string): Promise<{ ok: true; amounts: Record<string, number> } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, amounts: await readFreight(String(date)) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "운반비를 읽지 못했습니다" };
  }
}

/** 확정 목록: 기사님 하루 운반비 저장 (null = 지움) */
export async function saveFreight(date: string, truckId: string, amount: number | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    await writeFreight(String(date), String(truckId), amount == null ? null : Number(amount), user.email ?? "");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "운반비를 저장하지 못했습니다" };
  }
}

/** 배차 계획 '출고 창고': 품목별 창고 전부 */
export async function loadLineDepots(): Promise<{ ok: true; map: LineDepots; auto: LineAuto; last: LastDepots } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, ...(await readLineDepots()) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "출고 창고를 읽지 못했습니다" };
  }
}

/** 배차 계획 '출고 창고': 바뀐 줄 저장 */
export async function saveLineDepots(changes: LineDepotChange[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    if (!Array.isArray(changes)) throw new Error("값이 올바르지 않습니다");
    await writeLineDepots(
      changes.map((c) => ({ quoteNo: String(c.quoteNo ?? ""), lineKey: String(c.lineKey ?? ""), depotId: c.depotId ? String(c.depotId) : null, auto: c.auto === true })),
      user.email ?? "",
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "출고 창고를 저장하지 못했습니다" };
  }
}

/** 결제·충전이 필요한 서비스 자동 점검 (키 값은 돌려주지 않는다) */
export async function checkServices(): Promise<HealthSnapshot> {
  await requireAllowedUser();
  return { at: new Date().toISOString(), results: await checkAllServices() };
}

// ── 기사 관리 (운영 관리 화면) ──

export async function loadDriverList(): Promise<{ ok: true; drivers: Driver[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, drivers: await readDrivers() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "기사 목록을 읽지 못했습니다" };
  }
}

const inRange = (v: number | undefined, lo: number, hi: number) => v == null || (Number.isFinite(v) && v >= lo && v <= hi);

export async function saveDriver(d: Driver): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  if (!d.id || !d.name?.trim()) return { ok: false, error: "기사 이름을 적어 주세요." };
  if (![4500, 4700, 5000].includes(d.capacityKg)) return { ok: false, error: "차 톤수는 4.5·4.7·5톤 중 하나입니다." };
  if (!inRange(d.heightCm, 150, 450)) return { ok: false, error: "차 높이는 1.5~4.5m 사이로 적어 주세요." };
  if (!inRange(d.lengthCm, 300, 1300)) return { ok: false, error: "차 길이는 3~13m 사이로 적어 주세요." };
  if (!inRange(d.totalKg, 1000, 40000)) return { ok: false, error: "총중량은 1~40톤 사이로 적어 주세요." };
  if (d.locationConsentOn && !/^\d{4}-\d{2}-\d{2}$/.test(d.locationConsentOn)) return { ok: false, error: "위치 동의 날짜가 올바르지 않습니다." };
  try {
    await upsertDriver(d, user.email);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "기사를 저장하지 못했습니다" };
  }
}

export async function removeDriver(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    await deleteDriver(id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "기사를 지우지 못했습니다" };
  }
}

// ── 출발지(창고) 목록 (quote_delivery_depots, 운영 관리 → 창고) ──


export async function loadDepots(): Promise<{ ok: true; depots: Depot[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, depots: await readDepots() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "창고를 읽지 못했습니다" };
  }
}

export async function saveDepot(d: Depot): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  if (!d || typeof d.id !== "string" || !/^[\w-]{1,60}$/.test(d.id)) return { ok: false, error: "잘못된 창고입니다." };
  const name = String(d.name ?? "").trim();
  const address = String(d.address ?? "").trim();
  if (!name || name.length > 40) return { ok: false, error: "창고 이름을 40자 안으로 적어 주세요." };
  if (!address || address.length > 200) return { ok: false, error: "주소를 적어 주세요." };
  if (!/\d/.test(address)) return { ok: false, error: "주소에 번지(건물 번호)까지 적어 주세요." };
  try {
    // 상차 시간: 둘 다 있고 앞이 빨라야 함. 없으면 시간 제한 없음
    const range = (r: unknown) => {
      const x = r as { from?: unknown; to?: unknown } | null | undefined;
      const from = Number(x?.from);
      const to = Number(x?.to);
      return x && Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to <= 1440 && from < to ? { from, to } : null;
    };
    if (d.hours && !range(d.hours)) return { ok: false, error: "상차 시간의 끝이 시작보다 늦어야 합니다." };
    if (d.lunch && !range(d.lunch)) return { ok: false, error: "점심 시간의 끝이 시작보다 늦어야 합니다." };
    const load = d.loadMin == null || d.loadMin === ("" as unknown) ? null : Number(d.loadMin);
    if (load != null && (!Number.isInteger(load) || load < 0 || load > 240)) return { ok: false, error: "상차 걸리는 시간은 0~240분으로 적어 주세요." };
    await writeDepot({ id: d.id, name, address, isDefault: false, hours: range(d.hours), lunch: range(d.lunch), loadMin: load }, user.email);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "창고를 저장하지 못했습니다" };
  }
}

export async function removeDepot(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (typeof id !== "string" || !id || id.length > 60) return { ok: false, error: "잘못된 창고입니다." };
  try {
    await removeDepotRow(id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "창고를 지우지 못했습니다" };
  }
}

// ── 날짜별 하던 작업 (quote_delivery_drafts) ──

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 날짜별 작업 목록 (날짜 목록의 '작업 중' 표시용). 배송일이 7일 지난 작업은 이때 지운다 */
export async function loadDraftList(today: string): Promise<{ ok: true; list: DraftInfo[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!DATE_RE.test(today)) return { ok: false, error: "날짜가 이상합니다" };
  try {
    return { ok: true, list: await listDrafts(today) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "작업 목록을 읽지 못했습니다" };
  }
}

/** 그 날짜 작업. 작업이 없으면 lastSettings = 가장 최근에 쓴 설정 (새 날짜는 이 값으로 시작) */
export async function loadDraft(date: string): Promise<{ ok: true; draft: Draft | null; lastSettings: DraftSettings | null } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!DATE_RE.test(date)) return { ok: false, error: "날짜가 이상합니다" };
  try {
    const draft = await readDraft(date);
    return { ok: true, draft, lastSettings: draft ? null : await readLatestSettings() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "작업을 읽지 못했습니다" };
  }
}

export async function saveDraft(date: string, tab: string, settings: DraftSettings, result: DraftResult | null, mode?: DeliveryMode): Promise<{ ok: true; at: number } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  if (!DATE_RE.test(date)) return { ok: false, error: "날짜가 이상합니다" };
  try {
    const wrong = await modeMismatch(mode);
    if (wrong) return { ok: false, error: wrong };
    return { ok: true, at: await writeDraft(date, tab, settings, result, user.email) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "작업을 저장하지 못했습니다" };
  }
}

export async function clearDraft(date: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!DATE_RE.test(date)) return { ok: false, error: "날짜가 이상합니다" };
  try {
    await deleteDraft(date);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "지우지 못했습니다" };
  }
}

