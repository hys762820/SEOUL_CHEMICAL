"use server";

import { requireAllowedUser } from "@/lib/auth/session";
import { getGeocoder } from "./_adapters/geocode";
import { kakaoPlaceSearch } from "./_adapters/geocode/kakao";
import { pickPlace, placeQueries } from "./_lib/place";
import { estimateRoute, getRouteProvider, getTmapKey, getTravelProvider, MANY_CHUNK, MANY_RADIUS_M } from "./_adapters/route";
import { tmapTruckTrip, truckSpecOf } from "./_adapters/route/tmap";
import { distanceM } from "./_lib/dispatch";
import { DEPOT } from "./_lib/regions";
import { parseReceiptWorkbook, type ParsedSheet } from "./_lib/excel";
import { readHistoryRows } from "./_lib/history-db";
import { ackChanges, listChanges } from "./_lib/changes-db";
import type { DeliveryChange } from "./_lib/changes";
import { addressCandidates } from "./_lib/address";
import { incheonAlternatives, regionFromAdmin, regionFromText } from "./_lib/regions";
import type { LatLng, Leg } from "./_lib/types";
import { checkAllServices } from "./_adapters/billing/health";
import type { HealthSnapshot } from "./_lib/billing";
import { deleteDriver, readDrivers, readStore, setDriverEmployment, upsertDriver, writeStore } from "./_lib/store-db";
import type { Driver } from "./_lib/fleet";
import type { TruckSize } from "./_lib/drivers";
import type { StoreChanges, StoreSnapshot } from "./_lib/store";

// 배차 화면이 부르는 서버 작업. 엑셀과 주소는 처리만 하고 어디에도 저장하지 않는다.

/** 서버 액션으로 보낼 수 있는 파일 크기는 기본 1MB 다. 접수내역 파일은 약 130KB. */
const MAX_FILE_BYTES = 1024 * 1024;

export async function parseUpload(form: FormData): Promise<ParsedSheet | { error: string }> {
  await requireAllowedUser();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "파일을 골라 주세요." };
  if (!/\.xlsx$/i.test(file.name)) return { error: "엑셀(.xlsx) 파일만 올릴 수 있습니다. 구글 시트는 [파일 → 다운로드 → Microsoft Excel]로 받으세요." };
  if (file.size > MAX_FILE_BYTES) return { error: "파일이 1MB 를 넘습니다. 필요한 기간만 남겨 다시 올려 주세요." };
  try {
    return await parseReceiptWorkbook(await file.arrayBuffer());
  } catch (e) {
    return { error: e instanceof Error ? e.message : "엑셀을 읽지 못했습니다." };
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

export async function geocodeAddresses(addresses: string[]): Promise<GeocodeBatch> {
  await requireAllowedUser();
  const geocoder = getGeocoder();
  const items = await pool(addresses.slice(0, 200), 4, async (address): Promise<GeocodeItem> => {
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
  return { service: geocoder.name, storable: geocoder.storable, items };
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
  source: "tmap" | "estimate";
  /** TMAP 이 정한 방문 순서 (배송지 id) */
  order?: string[];
  error?: string;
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
      try {
        if (ids.length !== mid.length || mid.length === 0) throw new Error("배송지 정보 없음");
        const r = await tmapTruckTrip(tmap, req.points[0], ids.map((id, i) => ({ id, coord: mid[i] })), !req.keepOrder, {
          truck: truckSpecOf(req.capacityKg ?? 5000, req.truck),
          startTime: req.startAt,
        });
        return { id: req.id, legs: r.legs, path: r.path, order: r.order, source: "tmap" };
      } catch (e) {
        const r = await estimateRoute.route(req.points);
        return { id: req.id, ...r, source: "estimate", error: e instanceof Error ? e.message : String(e) };
      }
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

/** 한 번에 받을 수 있는 배송지 수 (한 권역씩 부른다) */
const MAX_TRAVEL_STOPS = 60;

/**
 * 배차 계획용 도로 거리표 (한 권역씩).
 * - 창고 ↔ 배송지: 자동차 길찾기로 한 곳씩 (창고 → 배송지 시간을 돌아오는 시간으로도 쓴다)
 * - 배송지 ↔ 배송지: 다중 목적지 길찾기로 한 곳에서 반경 10km 안의 다른 곳들을 한 번에
 * 못 받은 쌍은 화면에서 직선 거리로 어림한다. id "depot" 은 창고.
 */
export async function travelTimes(stops: { id: string; lat: number; lng: number }[]): Promise<TravelResponse> {
  await requireAllowedUser();
  const provider = getTravelProvider();
  if (!provider) return { live: false, service: "직선 거리 어림", pairs: [], failed: 0 };
  const list = stops.slice(0, MAX_TRAVEL_STOPS);
  // TMAP: 창고 + 배송지를 한 번에 (30곳씩)
  if (provider.matrix) {
    try {
      const r = await provider.matrix([{ id: "depot", ...DEPOT.coord }, ...list]);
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
      const r = await provider.oneToOne(DEPOT.coord, s);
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
export async function loadDeliveryStore(): Promise<{ ok: true; store: StoreSnapshot } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, store: await readStore() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "DB 를 읽지 못했습니다" };
  }
}

/** 바뀐 것만 DB 에 쓴다 (견적번호 없는 줄은 쓰지 않음) */
export async function saveDeliveryStore(changes: StoreChanges): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    await writeStore(changes, user.email);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "DB 에 저장하지 못했습니다" };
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

/** 배차 계획 표: 기사 구분(정직원·용달)만 저장 */
export async function saveDriverEmployment(id: string, employment: "direct" | "contract" | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  if (!id || (employment !== null && employment !== "direct" && employment !== "contract")) return { ok: false, error: "잘못된 입력입니다." };
  try {
    await setDriverEmployment(id, employment, user.email);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "저장하지 못했습니다" };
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
