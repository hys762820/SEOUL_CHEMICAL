// 배차 계산. 외부 API 없이 좌표만으로 한다.
//
// 1. 지역(권역)으로 나누지 않는다. 가까운 곳끼리 묶는다 (회사: "권역으로만 묶으면 실무에서 못 씀").
//    권역은 "시흥 몇 곳, 인천 몇 곳" 보기용으로만 쓴다.
// 2. 지하(또는 메모에 '독차')인 곳은 혼자 한 노선 (3차 미팅: 지하는 묶음에서 뺀다).
// 3. 차 한도(maxKg)가 넘는 아파트는 한도씩 나눠 따로 차를 잡고, 남은 양만 다른 아파트와 묶는다.
// 4. 근교 거리(maxSpanKm) 안으로 이어진 곳끼리 덩어리로 나눈다. 한 차 안 아파트끼리는 서로 모두 그 거리 안이어야
//    하므로, 다른 덩어리끼리는 어차피 한 차에 못 싣는다 (나눠도 답은 같고 계산만 빠르다).
// 5. 덩어리 안에서 차량 수가 가장 적고, 같으면 총 거리가 가장 짧게 묶는다 (optimize.ts).
// 6. 차마다 방문 순서를 정한다. 창고 출발 → … → 창고 복귀의 총 거리가 가장 짧은 순서 (방문 6곳이면 720가지를 다 본다).
// 7. 실은 양이 4.5톤을 넘으면 5톤 차, 아니면 4.5톤 차.

import { distanceM } from "./geo";
import { farthestFirst, solveRegion, TourCache } from "./optimize";
import { lateBy, type TimeWindow } from "./time-window";
import type { LatLng, Leg, PlannedVehicle, Stop, VehicleType } from "./types";

export const TRUCK_MAX_KG = 5000;
export const SMALL_TRUCK_MAX_KG = 4500;
/** 한 노선 최대 방문 수 기본값. 0 = 제한 없음 (무게·복귀 마감으로만 막는다). 회사가 원하면 화면에서 숫자를 고른다 */
export const DEFAULT_MAX_STOPS = 0;
/** 기사 1명 하루 최대 운행 기본값 (회사 답변 2026-12-09: 보통 1회 납품 뒤 퇴근). 모자라면 배차 계획이 '2번 돌면 해결'을 알려 준다 */
export const DEFAULT_TRIPS_PER_TRUCK = 1;
/** 한 곳 하차 기본 시간(분). 회사 운반비 시트의 작업시간 60분(2026-12-10)에 맞춤. 곳마다 화면에서 바꿀 수 있다 */
export const DEFAULT_UNLOAD_MIN = 60;

/**
 * 차 톤수보다 이만큼(비율)까지는 한 곳을 나누지 않고 한 차에 싣는다 (경고만). 예: 5톤 차에 5.1톤 한 곳.
 * 조금 넘는다고 나누면 남은 100kg 때문에 차 한 대가 먼 곳까지 따로 간다. 10%는 도로교통법 시행령 제22조(화물차 적재중량 110% 이내) 기준
 */
export const OVERLOAD_OK = 0.1;
/** 이 차가 이 무게를 실을 수 있나. 한 곳만 싣는 운행은 OVERLOAD_OK 까지 봐준다 */
export const canCarry = (capacityKg: number, loadKg: number, oneStop = false) => loadKg <= capacityKg * (oneStop ? 1 + OVERLOAD_OK : 1) + 1e-6;

export function vehicleTypeFor(loadKg: number): VehicleType {
  return loadKg > SMALL_TRUCK_MAX_KG ? "5톤" : "4.5톤";
}

export { distanceM } from "./geo";

/** 한 노선 안 아파트끼리 최대 거리 기본값 (km). 루티의 "근교 3~15km 묶기"에 맞춘 값 (2차 미팅 녹취) */
export const DEFAULT_MAX_SPAN_KM = 15;
/** 근교 묶기로 고를 수 있는 범위 (km). 권역으로 나누지 않으므로 '제한 없음'은 두지 않는다 */
export const MIN_SPAN_KM = 3;
export const MAX_SPAN_KM = 15;

type Solo = NonNullable<PlannedVehicle["solo"]>;
type SoloStop = Pick<Stop, "unloadPlace" | "notes" | "gov">;

/** 관공서 운행을 싣는 큰 차: 이 톤수보다 큰 차 (예: 25톤). 큰 차는 관공서만, 관공서는 큰 차만 */
export const isBigTruck = (capacityKg: number) => capacityKg > TRUCK_MAX_KG;
/** 큰 차 기사가 없을 때 관공서 한 곳을 나누는 기준 (나누지 않고 통째로 한 대. 25톤) */
export const GOV_TRUCK_KG = 25000;

/** 혼자 가야 하는 곳 (독차): 관공서로 표시했거나, 하차 장소가 지하이거나 메모에 '독차'. 아니면 null */
export function soloOf(s: SoloStop): Solo | null {
  if (s.gov) return "관공서";
  if (/지하/.test(s.unloadPlace ?? "")) return "지하";
  if ((s.notes ?? []).some((n) => /독차/.test(n))) return "독차";
  return null;
}

/** 노선이 독차인지 (계산 때 붙인 값, 없으면 들어간 곳으로 다시 본다: 저장된 확정 노선 등) */
export function soloOfTrip(v: Pick<PlannedVehicle, "solo" | "stops">, byId: Record<string, SoloStop | undefined>): Solo | null {
  // 관공서는 나중에 표시할 수도 있으니 들어간 곳을 먼저 본다
  if (v.stops.some((x) => byId[x.stopId]?.gov)) return "관공서";
  if (v.solo) return v.solo;
  for (const x of v.stops) {
    const st = byId[x.stopId];
    const s = st && soloOf(st);
    if (s) return s;
  }
  return null;
}

/** 독차 표시 글자 */
export const soloLabel = (s: Solo) => (s === "관공서" ? "관공서" : "지하 · 독차");

/**
 * 길찾기 API 없이 이동을 추정한다. 도로는 직선보다 약 1.35배 길고,
 * 가까운 시내는 시속 30km, 먼 거리는 고속도로를 타서 시속 60km 로 본다.
 */
export function estimateLeg(a: LatLng, b: LatLng): Leg {
  const road = distanceM(a, b) * 1.35;
  return { distanceM: Math.round(road), durationMin: Math.round(roadMinutes(road)) };
}

/** 도로 거리(m) → 걸리는 시간(분). 교통 상황과 상관없는 평균 속도: 10km 미만 시속 30km, 30km 미만 45km, 그 이상 60km */
export function roadMinutes(roadM: number): number {
  const km = roadM / 1000;
  const speed = km < 10 ? 30 : km < 30 ? 45 : 60;
  return (km / speed) * 60;
}

type Piece = { stopId: string; kg: number; coord: LatLng };

/** 방문 순서: 창고 → … → 창고 총 거리가 가장 짧은 순서. 7곳까지는 모든 순서를 본다. */
export function orderStops<T extends { coord: LatLng }>(depot: LatLng, items: T[], dist: (a: LatLng, b: LatLng) => number = distanceM): T[] {
  if (items.length <= 1) return items.slice();
  const tour = (order: T[]) => {
    let sum = dist(depot, order[0].coord);
    for (let i = 1; i < order.length; i++) sum += dist(order[i - 1].coord, order[i].coord);
    return sum + dist(order[order.length - 1].coord, depot);
  };
  if (items.length <= 7) {
    let best = items.slice();
    let bestLen = tour(best);
    const permute = (arr: T[], k: number) => {
      if (k === arr.length) {
        const len = tour(arr);
        if (len < bestLen - 1e-6) {
          bestLen = len;
          best = arr.slice();
        }
        return;
      }
      for (let i = k; i < arr.length; i++) {
        [arr[k], arr[i]] = [arr[i], arr[k]];
        permute(arr, k + 1);
        [arr[k], arr[i]] = [arr[i], arr[k]];
      }
    };
    permute(items.slice(), 0);
    // 순환 경로라 앞뒤를 뒤집어도 거리가 (거의) 같다. 뒤집은 쪽이 더 짧으면 뒤집고, 같으면 가까운 곳부터 들르는 쪽을 고른다.
    const rev = best.slice().reverse();
    const tb = tour(best);
    const tr = tour(rev);
    if (tr < tb - 1e-6 || (Math.abs(tr - tb) <= 1e-6 && dist(depot, best[0].coord) > dist(depot, best[best.length - 1].coord))) best = rev;
    return best;
  }
  // 많으면 가까운 곳 먼저 + 2-opt
  const rest = items.slice();
  const order: T[] = [];
  let cur = depot;
  while (rest.length) {
    rest.sort((a, b) => dist(cur, a.coord) - dist(cur, b.coord));
    const next = rest.shift()!;
    order.push(next);
    cur = next.coord;
  }
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const cand = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        if (tour(cand) < tour(order) - 1e-6) {
          order.splice(0, order.length, ...cand);
          improved = true;
        }
      }
    }
  }
  return order;
}

export type PlanOptions = {
  depot: LatLng;
  /** 한 노선 최대 방문 수. 0 이나 없으면 제한 없음 (무게·시간으로만 막는다) */
  maxStops?: number;
  /** false 면 먼 곳부터 채우기만 한다 (빠른 미리보기용) */
  optimize?: boolean;
  /** 한 노선 최대 적재(kg). 기본 5톤. 4.5톤 차를 쓰게 하려면 4500 */
  maxKg?: number;
  /**
   * 한 곳이 이보다 무거우면 이만큼씩 떼어 따로 한 대 (기본 maxKg). 오늘 켜진 차 중 가장 큰 톤수를 준다.
   * maxKg 보다 크면, 그 사이 무게인 곳은 나누지 않고 혼자 한 노선 (큰 차가 싣는다)
   */
  splitKg?: number;
  /** 관공서 한 곳을 나누는 기준 (큰 차 톤수). 기본 25톤 */
  govKg?: number;
  /** 두 곳 사이 '거리'. 기본은 직선 거리(m). 실제 이동 시간(초)을 주면 그걸로 묶고 순서를 정한다 (travel.ts) */
  dist?: (a: LatLng, b: LatLng) => number;
  /** 한 노선 안 아파트끼리 최대 거리(km). 0 이나 없으면 거리 제한 없음 (시험용. 화면은 3~15km) */
  maxSpanKm?: number;
  /** 근교 묶기에 쓰는 거리(m). 기본 직선, 도로 거리표가 있으면 도로 거리 */
  spanDist?: (a: LatLng, b: LatLng) => number;
};

export type PlanResult = {
  vehicles: PlannedVehicle[];
  /** 좌표나 무게가 없어 배차하지 못한 배송지 */
  skipped: string[];
  /** 총 이동 거리 (창고 출발·복귀 포함). 직선 거리(m), dist 를 주면 그 단위(실제 이동 시간이면 초) */
  totalLengthM: number;
};

/**
 * 근교 거리 안으로 이어진 곳끼리 덩어리로 나눈다 (A-B 가깝고 B-C 가까우면 A·B·C 한 덩어리).
 * near 가 없으면 모두 한 덩어리.
 */
export function clustersOf<T extends { coord: LatLng }>(items: T[], near?: (a: LatLng, b: LatLng) => boolean): T[][] {
  if (!near) return items.length ? [items] : [];
  const parent = items.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) if (root(i) !== root(j) && near(items[i].coord, items[j].coord)) parent[root(i)] = root(j);
  const groups = new Map<number, T[]>();
  items.forEach((x, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), x]));
  return [...groups.values()];
}

export function planVehicles(stops: Stop[], opts: PlanOptions): PlanResult {
  const maxStops = opts.maxStops || Infinity;
  const capKg = opts.maxKg ?? TRUCK_MAX_KG;
  const splitKg = Math.max(capKg, opts.splitKg ?? capKg);
  const dist = opts.dist ?? distanceM;
  const spanDist = opts.spanDist ?? distanceM;
  const maxSpanM = opts.maxSpanKm ? opts.maxSpanKm * 1000 : undefined;
  const vehicles: PlannedVehicle[] = [];
  const skipped: string[] = [];
  let totalLength = 0;

  const ok = stops.filter((s) => {
    if (s.coord && s.weightKg > 0) return true;
    skipped.push(s.id);
    return false;
  }) as (Stop & { coord: LatLng })[];
  const regionOf = new Map(ok.map((s) => [s.id, s.regionId ?? ""]));
  // 덩어리: 독차가 아닌 곳끼리 근교 거리로. 독차는 혼자 한 덩어리
  const shared = ok.filter((s) => !soloOf(s));
  const near = maxSpanM == null ? undefined : (a: LatLng, b: LatLng) => Math.min(spanDist(a, b), spanDist(b, a)) <= maxSpanM;
  const groups: { id: string; stops: (Stop & { coord: LatLng })[] }[] = [
    ...clustersOf(shared, near).map((g, i) => ({ id: `g${i + 1}`, stops: g })),
    ...ok.filter((s) => soloOf(s)).map((s) => ({ id: `solo-${s.id}`, stops: [s] })),
  ];
  // 노선의 대표 권역: 가장 많이 싣는 곳의 권역 (저장용. 화면에는 들어간 지역을 다 적는다)
  const mainRegion = (list: { stopId: string; pieceKg: number }[]) =>
    regionOf.get(list.slice().sort((a, b) => b.pieceKg - a.pieceKg)[0]?.stopId ?? "") ?? "";

  const tours = new TourCache(opts.depot, dist, orderStops);
  const lim = { maxKg: capKg, maxStops, maxSpanM, spanDist };
  groups.forEach((g) => {
    const pieces: Piece[] = [];
    for (const s of g.stops) {
      const solo = soloOf(s) ?? undefined;
      // 관공서는 큰 차 톤수로 나눈다 (5톤씩 나누지 않음)
      const cut = solo === "관공서" ? Math.max(splitKg, opts.govKg ?? GOV_TRUCK_KG) : splitKg;
      let left = s.weightKg;
      // 가장 큰 차 톤수가 넘으면 그만큼씩 따로 한 대 (독차는 나눈 차 모두 독차)
      while (left > cut + 1e-6 || (solo && left > 1e-6)) {
        // 조금만 넘으면(OVERLOAD_OK 안) 나누지 않고 통째로 한 대
        const kg = canCarry(cut, left, true) ? left : Math.min(left, cut);
        vehicles.push({ id: "", regionId: s.regionId ?? "", groupId: g.id, type: solo === "관공서" ? `${Number((cut / 1000).toFixed(1))}톤` : vehicleTypeFor(kg), loadKg: kg, stops: [{ stopId: s.id, pieceKg: kg }], ...(solo ? { solo } : {}) });
        left -= kg;
        totalLength += dist(opts.depot, s.coord) + dist(s.coord, opts.depot);
      }
      if (left > 1e-6) pieces.push({ stopId: s.id, kg: left, coord: s.coord });
    }
    if (pieces.length === 0) return;
    const sol = opts.optimize === false ? { routes: farthestFirst(opts.depot, pieces, lim, dist), method: "먼 곳부터" } : solveRegion(opts.depot, pieces, lim, tours, dist);
    for (const route of sol.routes) {
      const { order, length } = tours.get(route);
      totalLength += length;
      const kg = route.reduce((s, p) => s + p.kg, 0);
      const list = order.map((p) => ({ stopId: p.stopId, pieceKg: p.kg }));
      vehicles.push({ id: "", regionId: mainRegion(list), groupId: g.id, type: vehicleTypeFor(kg), loadKg: kg, stops: list });
    }
  });

  // 덩어리 순서, 그 안에서 큰 차 먼저로 번호를 붙인다.
  const groupOrder = groups.map((g) => g.id);
  vehicles.sort((a, b) => groupOrder.indexOf(a.groupId!) - groupOrder.indexOf(b.groupId!) || b.loadKg - a.loadKg);
  vehicles.forEach((v, i) => (v.id = `${i + 1}호차`));
  return { vehicles, skipped, totalLengthM: Math.round(totalLength) };
}

/** "08:00" → 480 */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** 480 → "08:00". 하루를 넘으면 "+1 01:10" */
export function fromMinutes(total: number): string {
  const day = Math.floor(total / 1440);
  const t = ((Math.round(total) % 1440) + 1440) % 1440;
  const s = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  return day > 0 ? `+${day} ${s}` : s;
}

export type Timeline = {
  /** 각 배송지 하차 시작 시각(분). 약속 시간보다 일찍 오면 약속 시작 시각 */
  arrive: number[];
  /** 약속 시간 전에 도착해 기다린 시간(분) */
  wait: number[];
  /** 약속 시간보다 늦게 도착한 시간(분). 0 이면 맞음 */
  late: number[];
  /** 각 배송지 하차 끝 시각(분) */
  leave: number[];
  /** 창고 복귀 시각(분) */
  back: number;
  totalDistanceM: number;
  /** 마지막 배송지 → 창고 */
  returnLeg: Leg;
  /** 노선 안에서 쉰 때. afterStop = 이 배송지(0부터) 하차 뒤에 쉼 */
  rest: { afterStop: number; from: number; to: number } | null;
};

/** 기사 휴식 (점심 포함, 하루 한 번) len분. from~to = 평소 점심때 (벗어나면 알림) */
export type Rest = { from: number; to: number; len: number };
/** 평소 점심때 11:00~14:00. 담당자는 휴식 길이만 정한다 */
export const REST_RANGE = { from: 11 * 60, to: 14 * 60 } as const;
/** 노선 안 휴식 자리: afterStop 번째(0부터) 배송지 하차를 마치고 바로 len분 */
export type RestSpot = { afterStop: number; len: number };
/** 하루 중 쉬는 자리. afterStop = null 이면 창고에서 (trip 번째 노선 출발 전, trip = 노선 수면 마지막 복귀 뒤) */
export type DayRest = { trip: number; afterStop: number | null; from: number; to: number };
/**
 * 범위 밖에서 쉬게 된 이유 (약속이 먼저라 범위 밖 가장 가까운 자리로 옮김):
 * - promise: 범위 안에서 쉬면 이 곳(노선·배송지 번호 0부터) 약속에 늦음
 * - driving: 범위 안에 하차를 마치거나 창고에 오는 때가 없음 (계속 운전 중)
 */
export type RestIssue = { kind: "promise"; trip: number; stop: number } | { kind: "driving" };
export type DayPlan = { starts: number[]; tls: Timeline[]; rest: DayRest | null; issue: RestIssue | null };

/** 이만큼(분) 넘게 약속을 기다리게 되면 출발을 늦춘다 (planDay) */
export const DELAY_MIN_WAIT = 30;

/**
 * 기사 한 명의 하루(노선 순서대로) 출발 시각과 쉬는 자리를 정한다.
 * 쉴 수 있는 자리: 하차를 마친 때(노선의 마지막 곳은 빼고 · 2026-12-08), 창고에 돌아온 때(다시 싣는 동안 같이 쉼).
 * 마지막 곳 하차 뒤에 쉬는 것보다 창고에 와서 쉬는 쪽이 하루가 같거나 일찍 끝난다(다음 노선이면 싣는 동안 같이 쉼). 범위(보통 11~14시)는 '평소 점심때'로, 그 안에 쉬기 시작하면 정상, 아니면 알린다.
 * 고르는 법: 약속에 늦는 곳이 안 늘어나는 자리 중 12시에 가장 가까운 자리 (같으면 하루가 일찍 끝나는 자리). 점심때 전 자리는 다른 자리가 없을 때만.
 * 그 자리가 범위 밖이면 이유(issue)를 남긴다 (약속 때문 / 계속 운전 중).
 * 하루 일이 휴식 범위 전에 끝나거나, 범위가 끝날 무렵에야 출발하면 안 쉰다.
 * prevBack: 첫 노선 전에 창고에 돌아온 시각 (확정 노선 뒤). rest = null 이면 안 쉼(또는 이미 쉼).
 * 약속까지 30분 넘게 기다리게 되는 노선은 그만큼 늦게 출발한다 (복귀 · 약속은 그대로).
 */
export function planDay(o: {
  count: number;
  firstStart: number;
  prevBack?: number | null;
  reloadMin: number;
  rest: Rest | null;
  tl: (i: number, start: number, spot: RestSpot | null) => Timeline;
  /** 출발 시각을 고정한 노선 (확정할 때 정한 값). 앞 노선이 늦게 오면 그보다 늦게 나간다 (화면이 알림) */
  fixed?: (i: number) => number | null | undefined;
}): DayPlan {
  type Cand = { trip: number; afterStop: number | null; p: number };
  const len = o.rest?.len ?? 0;
  const lateOf = (t: Timeline) => t.late.reduce((a, b) => a + b, 0);
  // 약속 시간 전에 한참(30분 넘게) 기다리게 되면 그만큼 늦게 출발한다. 창고 복귀 · 약속은 그대로라 다음 운행은 안 바뀐다.
  // 앞 곳의 약속 끝을 넘으면 덜 미룬다. 출발 시각은 10분 단위
  const later = (i: number, at: number, spot: RestSpot | null) => {
    let t = o.tl(i, at, spot);
    for (let n = 0; n < 10; n++) {
      // 앞 곳의 짧은 대기(30분 안)는 넘기고, 30분 넘게 기다리는 첫 곳을 본다 (미루면 앞 곳 대기는 저절로 없어짐)
      const w = t.wait.find((x) => x >= DELAY_MIN_WAIT) ?? 0;
      if (w < DELAY_MIN_WAIT) break;
      let moved = false;
      for (let s = Math.floor(w / 10) * 10; s >= 10; s = Math.floor(s / 20) * 10) {
        const nt = o.tl(i, at + s, spot);
        if (lateOf(nt) <= lateOf(t) && nt.back <= t.back + 5) {
          at += s;
          t = nt;
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
    return { at, t };
  };
  const run = (c: Cand | null) => {
    const starts: number[] = [];
    const tls: Timeline[] = [];
    let at = o.firstStart;
    if (c && c.trip === 0 && c.afterStop === null && o.prevBack != null) at = Math.max(at, c.p + len);
    for (let i = 0; i < o.count; i++) {
      const spot = c && c.trip === i && c.afterStop !== null ? { afterStop: c.afterStop, len } : null;
      const pin = o.fixed?.(i);
      const d = pin != null ? { at: Math.max(at, pin), t: o.tl(i, Math.max(at, pin), spot) } : later(i, at, spot);
      const t = d.t;
      starts.push(d.at);
      tls.push(t);
      at = t.back + o.reloadMin;
      if (c && c.trip === i + 1 && c.afterStop === null) at = Math.max(at, t.back + len);
    }
    return { starts, tls };
  };
  const base = run(null);
  const r = o.rest;
  if (!r || len <= 0) return { ...base, rest: null, issue: null };
  if (o.prevBack == null && o.firstStart >= r.to) return { ...base, rest: null, issue: null };
  const cands: Cand[] = [];
  for (let i = 0; i < o.count; i++) {
    const t = base.tls[i];
    if (i > 0) cands.push({ trip: i, afterStop: null, p: base.tls[i - 1].back });
    else if (o.prevBack != null) cands.push({ trip: 0, afterStop: null, p: o.prevBack });
    // 노선의 마지막 곳 하차 뒤는 빼고 창고에 와서 쉰다
    t.leave.forEach((p, j) => j < t.leave.length - 1 && cands.push({ trip: i, afterStop: j, p }));
  }
  const lastBack = o.count > 0 ? base.tls[o.count - 1].back : o.prevBack;
  if (lastBack != null) cands.push({ trip: o.count, afterStop: null, p: lastBack });
  // 같은 때면 창고가 먼저 (마지막 배송지 하차 끝보다 창고 도착이 늦으므로 시각 순서면 저절로)
  cands.sort((a, b) => a.p - b.p);
  if (!cands.length || cands[cands.length - 1].p < r.from) return { ...base, rest: null, issue: null };
  const lateSum = (x: { tls: Timeline[] }) => x.tls.reduce((n, t) => n + t.late.reduce((a, b) => a + b, 0), 0);
  const endOf = (x: { tls: Timeline[] }) => (x.tls.length ? x.tls[x.tls.length - 1].back : 0);
  const restOf = (c: Cand, x: { tls: Timeline[] }): DayRest => {
    const t = c.afterStop !== null ? x.tls[c.trip]?.rest : null;
    return t ? { trip: c.trip, afterStop: c.afterStop, from: t.from, to: t.to } : { trip: c.trip, afterStop: c.afterStop, from: c.p, to: c.p + len };
  };
  const l0 = lateSum(base);
  // 점심때 안에 쉬기 시작하면 정상 (끝나는 시각은 넘어가도 됨)
  const valid = cands.filter((c) => c.p >= r.from && c.p <= r.to);
  // 약속에 늦는 곳이 안 늘어나는 자리 중 쉬기 시작하는 때가 aim(12시)에 가장 가까운 자리 (같으면 하루가 일찍 끝나는 자리).
  // 하루 끝 창고는 늘 지장 없으므로 언젠가는 쉰다.
  const aim = r.from <= 12 * 60 && 12 * 60 <= r.to ? 12 * 60 : (r.from + r.to) / 2;
  type Pick = { c: Cand; x: ReturnType<typeof run>; late: number; end: number };
  let ok: Pick | null = null;
  for (const c of cands) {
    const x = run(c);
    const q = { c, x, late: lateSum(x), end: endOf(x) };
    if (q.late > l0) continue;
    // 점심때보다 이른 자리(10시 점심 등)는 늦은 자리가 하나도 없을 때만
    const far = (p: number) => (p < r.from ? 10_000 + (r.from - p) : Math.abs(p - aim));
    const d = far(c.p);
    const od = ok ? far(ok.c.p) : Infinity;
    if (d < od || (d === od && ok && q.end < ok.end)) ok = q;
  }
  if (!ok) return { ...base, rest: null, issue: null };
  if (valid.includes(ok.c)) return { ...ok.x, rest: restOf(ok.c, ok.x), issue: null };
  // 범위 밖으로 밀린 이유: 범위 안 자리가 있었으면 약속 때문(덜 늦는 자리에서 처음 늦는 곳), 없으면 계속 운전 중
  let issue: RestIssue = { kind: "driving" };
  let bad: Pick | null = null;
  for (const c of valid) {
    const x = run(c);
    const q = { c, x, late: lateSum(x), end: endOf(x) };
    if (!bad || q.late < bad.late) bad = q;
  }
  if (bad) {
    const hit = bad.x.tls.flatMap((t, i) => t.late.map((m, j) => ({ trip: i, stop: j, more: m > (base.tls[i]?.late[j] ?? 0) }))).find((q) => q.more);
    if (hit) issue = { kind: "promise", trip: hit.trip, stop: hit.stop };
  }
  return { ...ok.x, rest: restOf(ok.c, ok.x), issue };
}

/**
 * 출발 시각, 구간 이동, 배송지별 하차 시간으로 도착 예정 시각을 계산한다.
 * 약속 시간대(windows)가 있으면 시작 시각 전에 도착한 곳은 기다렸다가 하차하고, 끝 시각보다 늦으면 late 에 적는다.
 */
export function timeline(departMin: number, legs: Leg[], unloadMins: number[], windows?: (TimeWindow | null | undefined)[], spot?: RestSpot | null): Timeline {
  const arrive: number[] = [];
  const leave: number[] = [];
  const wait: number[] = [];
  const late: number[] = [];
  let rest: Timeline["rest"] = null;
  let t = departMin;
  for (let i = 0; i < unloadMins.length; i++) {
    t += legs[i]?.durationMin ?? 0;
    const w = windows?.[i];
    const waitMin = w?.from != null && t < w.from ? w.from - t : 0;
    t += waitMin;
    wait.push(waitMin);
    late.push(lateBy(t, w));
    arrive.push(t);
    t += unloadMins[i];
    leave.push(t);
    // 쉬는 자리면 하차를 마치고 바로 쉰다 (leave 는 하차 끝 시각 그대로)
    if (spot && spot.afterStop === i) {
      rest = { afterStop: i, from: t, to: t + spot.len };
      t += spot.len;
    }
  }
  const returnLeg = legs[unloadMins.length] ?? { distanceM: 0, durationMin: 0 };
  return {
    arrive,
    wait,
    late,
    leave,
    back: t + returnLeg.durationMin,
    totalDistanceM: legs.reduce((s, l) => s + l.distanceM, 0),
    returnLeg,
    rest,
  };
}

/**
 * 약속 시간대가 있는 노선의 방문 순서를 다시 정한다.
 * 늦는 시간 합이 가장 적은 순서를 고르고, 같으면 기다리는 시간 + 이동 시간이 적은 순서. 7곳까지는 모든 순서를 본다.
 * 시간대가 하나도 없으면 원래 순서(최단 거리)를 그대로 쓴다.
 */
export function orderForWindows<T extends { coord: LatLng; window: TimeWindow | null; unloadMin: number }>(
  depot: LatLng,
  items: T[],
  departMin: number,
  legOf: (a: LatLng, b: LatLng) => number = (a, b) => estimateLeg(a, b).durationMin,
): T[] {
  if (items.length <= 1 || items.every((x) => !x.window || (x.window.from == null && x.window.to == null))) return items;
  const cost = (order: T[]) => {
    let t = departMin;
    let late = 0;
    let prev = depot;
    for (const x of order) {
      t += legOf(prev, x.coord);
      if (x.window?.from != null && t < x.window.from) t = x.window.from;
      if (x.window?.to != null && t > x.window.to) late += t - x.window.to;
      t += x.unloadMin;
      prev = x.coord;
    }
    t += legOf(prev, depot);
    return late * 10000 + (t - departMin);
  };
  if (items.length > 7) {
    // 많으면 마감이 이른 곳부터 (마감 없는 곳은 원래 순서대로 뒤에)
    return items.slice().sort((a, b) => (a.window?.to ?? Infinity) - (b.window?.to ?? Infinity));
  }
  let best = items.slice();
  let bestCost = cost(best);
  const permute = (arr: T[], k: number) => {
    if (k === arr.length) {
      const c = cost(arr);
      if (c < bestCost - 1e-6) {
        bestCost = c;
        best = arr.slice();
      }
      return;
    }
    for (let i = k; i < arr.length; i++) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      permute(arr, k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  };
  permute(items.slice(), 0);
  return best;
}
