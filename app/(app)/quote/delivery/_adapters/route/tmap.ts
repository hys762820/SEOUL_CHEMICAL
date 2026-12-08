import type { Leg, LatLng } from "../../_lib/types";
import type { RouteResult, TravelProvider } from "./types";

// TMAP (SK open API, https://tmap-skopenapi.readme.io/reference)
// - 경로 매트릭스: 여러 곳 사이 도로 거리·시간표 (한 번에 최대 30곳 × 30곳, 승용차만 — 화물차 모드 없음) → 노선 묶기용 (도로 거리만 쓴다)
// - 경유지 순서 최적화 10: 노선의 방문 순서 + 화물차 경로 (트럭 높이·무게 제한 도로를 피함)
// - 다중 경유지 안내 30: 순서를 그대로 두고 화물차 경로만 (약속 시간이 있는 노선)
// 약관: 받은 데이터는 저장 후 24시간 넘게 쓰면 안 된다 → 저장하지 않고 배차할 때마다 받는다.
// 회사 용도는 종량제(Premium) 가입 후. 무료(Free)는 하루 매트릭스 20건·최적화 50건·다중 경유지 100건.

const BASE = "https://apis.openapi.sk.com/tmap";

/** 한 번에 보낼 수 있는 최대 지점 수 (매트릭스 출발지·도착지 각각) */
export const TMAP_MATRIX_MAX = 30;
/** 경유지 순서 최적화 10: 경유지 최대 10곳 */
export const TMAP_OPTIMIZE_MAX = 10;

/** 화물차 크기 (TMAP 단위: cm, kg) */
export type TruckSpec = { heightCm: number; widthCm: number; lengthCm: number; loadKg: number; totalKg: number };

/**
 * 차 톤수로 정하는 대략적인 카고 트럭 크기. 높이는 톤백을 실은 상태를 생각해 넉넉히 잡는다.
 * 4.5톤: 길이 7.5m·총중량 10톤 / 4.7·5톤: 길이 8.2m·총중량 11.5톤 (높이 3.5m, 폭 2.5m)
 * 기사 관리에 실제 차 높이·길이·총중량을 적어 두면(size) 그 값을 쓴다. TMAP 은 이 값으로 높이·중량 제한 도로를 피한다.
 */
export function truckSpecOf(capacityKg: number, size?: { heightCm?: number; lengthCm?: number; totalKg?: number }): TruckSpec {
  const base =
    capacityKg <= 4500
      ? { heightCm: 350, widthCm: 250, lengthCm: 750, loadKg: Math.max(capacityKg, 500), totalKg: 10000 }
      : { heightCm: 350, widthCm: 250, lengthCm: 820, loadKg: capacityKg, totalKg: 11500 };
  return {
    ...base,
    heightCm: size?.heightCm ?? base.heightCm,
    lengthCm: size?.lengthCm ?? base.lengthCm,
    totalKg: size?.totalKg ?? base.totalKg,
  };
}

function truckFields(t: TruckSpec) {
  return {
    truckType: "1",
    truckHeight: String(t.heightCm),
    truckWidth: String(t.widthCm),
    truckLength: String(t.lengthCm),
    truckWeight: String(t.loadKg),
    truckTotalWeight: String(t.totalKg),
  };
}

/** yyyyMMddHHmm (서울). 지난 시각이면 지금 */
export function tmapStartTime(iso?: string): string {
  const now = Date.now();
  const at = iso ? Math.max(new Date(iso).getTime(), now) : now;
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(at));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${g("year")}${g("month")}${g("day")}${g("hour")}${g("minute")}`;
}

/** 오늘(서울) 하루 사용량이 떨어진 TMAP 상품 (주소 → 날짜). 이 서버가 켜져 있는 동안만 기억해 그날은 다시 부르지 않는다 */
const quotaOut = new Map<string, string>();
const seoulDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const productOf = (path: string) => path.split("?")[0];

async function post(appKey: string, path: string, body: unknown): Promise<unknown> {
  if (quotaOut.get(productOf(path)) === seoulDay()) throw new Error("TMAP 실패 (429 QUOTA_EXCEEDED) 오늘 사용량 다 씀");
  const send = () =>
    fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { appKey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(40000),
    });
  let res = await send();
  let text = await res.text();
  // 초당 호출 수 제한이면 잠시 쉬었다가 다시. 하루 사용량이 다 떨어진 것(QUOTA_EXCEEDED)이면 다시 불러도 소용없다
  for (let attempt = 1; attempt < 4 && res.status === 429 && !isQuotaText(text); attempt++) {
    await new Promise((r) => setTimeout(r, 1000 * attempt));
    res = await send();
    text = await res.text();
  }
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // 아래에서 처리
  }
  const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
  if (res.status === 429 && isQuotaText(text)) quotaOut.set(productOf(path), seoulDay());
  if (!res.ok || err || data == null) {
    const msg = err?.message ?? text.slice(0, 120);
    throw new Error(`TMAP 실패 (${res.status}${err?.code ? ` ${err.code}` : ""}) ${msg}`);
  }
  return data;
}

const isQuotaText = (t: string) => /QUOTA_EXCEEDED/i.test(t);

/** TMAP 오류가 하루 사용량 부족인지 (상품마다 한도가 따로다) */
export function isTmapQuotaError(e: unknown): boolean {
  return isQuotaText(e instanceof Error ? e.message : String(e));
}

type Feature = {
  geometry: { type: "Point" | "LineString"; coordinates: number[] | number[][] };
  properties: { index?: string; viaPointId?: string; distance?: string; time?: string };
};

/** 경유지 경로 응답 → 방문 순서(viaPointId) + 구간별 거리·시간 + 지도 선 */
export function parseTmapRoute(data: unknown): RouteResult & { order: string[] } {
  const features = ((data as { features?: Feature[] })?.features ?? []).slice();
  const points = features.filter((f) => f.geometry.type === "Point").sort((a, b) => Number(a.properties.index) - Number(b.properties.index));
  const lines = features.filter((f) => f.geometry.type === "LineString").sort((a, b) => Number(a.properties.index) - Number(b.properties.index));
  if (lines.length === 0) throw new Error("TMAP: 경로 결과 없음");
  const order = points.map((p) => p.properties.viaPointId ?? "").filter(Boolean);
  const legs: Leg[] = lines.map((l) => ({ distanceM: Math.round(Number(l.properties.distance ?? 0)), durationMin: Math.round(Number(l.properties.time ?? 0) / 60) }));
  const path: [number, number][] = [];
  for (const l of lines) for (const c of l.geometry.coordinates as number[][]) path.push([c[0], c[1]]);
  return { order, legs, path };
}

const viaPoint = (id: string, p: LatLng) => ({ viaPointId: id, viaPointName: id, viaX: String(p.lng), viaY: String(p.lat) });
const startEnd = (depot: LatLng, startTime: string) => ({
  reqCoordType: "WGS84GEO",
  resCoordType: "WGS84GEO",
  startName: "depot",
  startX: String(depot.lng),
  startY: String(depot.lat),
  startTime,
  endName: "depot",
  endX: String(depot.lng),
  endY: String(depot.lat),
  searchOption: "0",
});

export type TmapRouteOpts = { truck: TruckSpec; startTime?: string };

/** 창고 → 배송지들 → 창고. optimize=true 면 방문 순서도 TMAP 이 화물차 기준으로 정한다 */
export async function tmapTruckTrip(appKey: string, depot: LatLng, stops: { id: string; coord: LatLng }[], optimize: boolean, opts: TmapRouteOpts): Promise<RouteResult & { order: string[] }> {
  // 이름에 한글을 넣으면 요청이 깨지는 경우가 있어 id 만 쓴다 (id 는 영문·숫자)
  const ids = stops.map((_, i) => `p${i}`);
  const byId = new Map(ids.map((id, i) => [id, stops[i].id]));
  const body = { ...startEnd(depot, tmapStartTime(opts.startTime)), viaPoints: stops.map((s, i) => viaPoint(ids[i], s.coord)), carType: "4", ...truckFields(opts.truck) };
  // 1곳이어도 순서 최적화 API 로 (다중 경유지 30 은 하루 한도가 작아 약속 시간 있는 노선에만 쓴다)
  const useOptimize = optimize && stops.length >= 1 && stops.length <= TMAP_OPTIMIZE_MAX;
  const data = await post(appKey, useOptimize ? "/routes/routeOptimization10?version=1" : "/routes/routeSequential30?version=1", body);
  const r = parseTmapRoute(data);
  const order = r.order.map((id) => byId.get(id)).filter((x): x is string => !!x);
  // 순서가 빠지면 보낸 순서 그대로
  return { ...r, order: order.length === stops.length ? order : stops.map((s) => s.id) };
}

/** 경로 안내 passList 로 넣을 수 있는 경유지 수 */
export const TMAP_PASS_MAX = 5;

type PassFeature = {
  geometry: { type: "Point" | "LineString"; coordinates: number[] | number[][] };
  properties: { index?: number; pointType?: string; distance?: number; time?: number };
};

/**
 * 경로 안내(경유지 passList) 응답 → 구간별 거리·시간 + 지도 선.
 * 선을 차례로 더하다가 경유지(B1, B2 …)나 도착(E) 점을 만나면 한 구간을 끊는다.
 */
export function parseTmapPassRoute(data: unknown, viaCount: number): RouteResult {
  const features = ((data as { features?: PassFeature[] })?.features ?? []).filter((f) => f.properties?.index != null);
  features.sort((a, b) => Number(a.properties.index) - Number(b.properties.index));
  const legs: Leg[] = [];
  const path: [number, number][] = [];
  let m = 0;
  let sec = 0;
  for (const f of features) {
    if (f.geometry.type === "LineString") {
      m += Number(f.properties.distance ?? 0);
      sec += Number(f.properties.time ?? 0);
      for (const c of f.geometry.coordinates as number[][]) path.push([c[0], c[1]]);
    } else if (/^(B\d+|E)$/.test(f.properties.pointType ?? "")) {
      legs.push({ distanceM: Math.round(m), durationMin: Math.round(sec / 60) });
      m = 0;
      sec = 0;
    }
  }
  if (legs.length !== viaCount + 1) throw new Error("TMAP: 경로 구간 수가 맞지 않음");
  return { legs, path };
}

/**
 * 순서를 그대로 둔 경로 (경로 안내 API, 경유지 5곳씩 끊어 부른다).
 * truck 이 있으면 화물차 경로 안내, 없으면 자동차(승용차) 경로 안내. 둘 다 출발 시각 교통 예측은 없다 (지금 교통).
 * 경유지 순서 최적화 · 다중 경유지 한도가 떨어졌을 때 대신 쓴다 (상품마다 하루 한도가 따로다).
 */
export async function tmapPassTrip(appKey: string, points: LatLng[], truck?: TruckSpec): Promise<RouteResult> {
  const legs: Leg[] = [];
  const path: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i += TMAP_PASS_MAX + 1) {
    const seg = points.slice(i, Math.min(i + TMAP_PASS_MAX + 2, points.length));
    const a = seg[0];
    const b = seg[seg.length - 1];
    const via = seg.slice(1, -1);
    const data = await post(appKey, truck ? "/truck/routes?version=1" : "/routes?version=1", {
      startX: String(a.lng),
      startY: String(a.lat),
      endX: String(b.lng),
      endY: String(b.lat),
      ...(via.length ? { passList: via.map((p) => `${p.lng},${p.lat}`).join("_") } : {}),
      reqCoordType: "WGS84GEO",
      resCoordType: "WGS84GEO",
      searchOption: "0",
      ...(truck ? truckFields(truck) : {}),
    });
    const r = parseTmapPassRoute(data, via.length);
    legs.push(...r.legs);
    path.push(...r.path);
  }
  return { legs, path };
}

type MatrixOut = { matrixRoutes?: { originIndex: number; destinationIndex: number; duration: number; distance: number; status?: string }[] };

/** 매트릭스 응답 → [출발 id, 도착 id, 초, 도로 거리 m] */
export function parseTmapMatrix(data: unknown, from: { id: string }[], to: { id: string }[]): { pairs: [string, string, number, number][]; failed: number } {
  const pairs: [string, string, number, number][] = [];
  let failed = 0;
  for (const r of (data as MatrixOut)?.matrixRoutes ?? []) {
    const a = from[r.originIndex]?.id;
    const b = to[r.destinationIndex]?.id;
    if (!a || !b || a === b) continue;
    if (r.status && r.status !== "Ok") failed++;
    else pairs.push([a, b, Math.round(r.duration), Math.round(r.distance)]);
  }
  return { pairs, failed };
}

/** 이동 시간표: 30곳씩 나눠 부른다 (n 곳이면 ceil(n/30)² 번) */
export function tmapTravel(appKey: string): TravelProvider {
  const matrix = async (points: { id: string; lat: number; lng: number }[]) => {
    const chunks: (typeof points)[] = [];
    for (let i = 0; i < points.length; i += TMAP_MATRIX_MAX) chunks.push(points.slice(i, i + TMAP_MATRIX_MAX));
    const pairs: [string, string, number, number][] = [];
    let failed = 0;
    for (const a of chunks)
      for (const b of chunks) {
        const data = await post(appKey, "/matrix?version=1", {
          origins: a.map((p) => ({ lon: String(p.lng), lat: String(p.lat) })),
          destinations: b.map((p) => ({ lon: String(p.lng), lat: String(p.lat) })),
          transportMode: "car",
        });
        const r = parseTmapMatrix(data, a, b);
        pairs.push(...r.pairs);
        failed += r.failed;
      }
    return { pairs, failed };
  };
  const one = async (from: LatLng, to: LatLng) => {
    const r = await matrix([
      { id: "a", ...from },
      { id: "b", ...to },
    ]);
    const hit = r.pairs.find((p) => p[0] === "a" && p[1] === "b");
    return hit ? { sec: hit[2], m: hit[3] } : null;
  };
  return {
    name: "TMAP 도로 거리",
    oneToOne: one,
    async oneToMany(from, targets) {
      const r = await matrix([{ id: "__from", ...from }, ...targets]);
      return new Map(r.pairs.filter((p) => p[0] === "__from").map((p) => [p[1], { sec: p[2], m: p[3] }]));
    },
    matrix,
  };
}

/**
 * 화물차 한 구간 (출발 → 도착) 운전 시간·거리. 기사 링크의 [TMAP 안내] 때 그 구간만 1번 다시 받는다 (지금 교통).
 * 결과의 분·km 만 쓰고 경로 선은 버린다 (저장하지 않음).
 */
export async function tmapTruckLeg(appKey: string, from: LatLng, to: LatLng, truck: TruckSpec): Promise<{ min: number; km: number }> {
  const data = await post(appKey, "/truck/routes?version=1", {
    startX: String(from.lng),
    startY: String(from.lat),
    endX: String(to.lng),
    endY: String(to.lat),
    reqCoordType: "WGS84GEO",
    resCoordType: "WGS84GEO",
    searchOption: "0",
    ...truckFields(truck),
  });
  const p = (data as { features?: { properties?: { totalTime?: number; totalDistance?: number } }[] })?.features?.[0]?.properties;
  if (!p?.totalTime) throw new Error("TMAP: 경로 결과 없음");
  return { min: Math.max(1, Math.round(p.totalTime / 60)), km: Math.round((p.totalDistance ?? 0) / 100) / 10 };
}
