// 확정한 노선 고정.
// 담당자가 아파트에 전화로 시간을 확인한 노선은 [확정]해 둔다. 확정한 노선은 [제외]나 다시 배차를 해도
// 그대로 두고, 나머지 배송지만 다시 묶어 기사에게 나눈다 (녹취: 가장 자주 반복되는 일).
//
// - 같은 기사의 노선은 앞 노선부터 확정된다. 2노선을 확정하면 1노선도 같이 확정한다
//   (1노선이 바뀌면 2노선 출발 시각이 바뀌어 전화로 맞춘 시간이 틀어지기 때문).
//   확정을 풀면 그 노선과 그 뒤 노선이 같이 풀린다.
// - 저장: DB(표 quote_delivery_locks, store.ts)에 날짜 → 확정 노선. 배송지는 견적번호로 저장한다 (엑셀을 다시 올려도 남게).
//   경로(길·구간 시간)는 저장하지 않는다 (TMAP 약관: 24시간 넘게 저장 금지). 다시 배차할 때 같은 순서로 새로 받는다.

import { stopKeys } from "./confirmations";
import type { PlannedVehicle, Stop } from "./types";

export type LockedTrip = {
  truckId: string;
  driverName: string;
  capacityKg: number;
  tripNo: number;
  regionId: string;
  /** 방문 순서대로. keys = 그 배송지의 견적번호들 */
  stops: {
    keys: string[];
    pieceKg: number;
    /** 약속을 못 지키는 줄 알고 [이대로 확정]한 이유 */
    lateOk?: string;
    /** 관리자 모드 [빼기]로 뺀 곳 (출발 뒤 일정이 바뀜). 대기 목록으로 돌아갔고, 이 운행에서는 없는 곳으로 본다 */
    cancelled?: true;
  }[];
  /** 확정할 때 고정한 출발 시각(분). 뒤에서 무엇을 고쳐도 안 바뀐다. 없으면(예전 확정) 화면이 계산 */
  startMin?: number;
  /** 배차 결과에서 손으로 고른 출발 창고 id (없으면 품목 창고로 자동) */
  depotPick?: string;
};

/** 날짜(YYYY-MM-DD) → 그날 확정한 노선 */
export type Locks = Record<string, LockedTrip[]>;

/** [빼기]로 뺀 곳을 뺀 나머지 (실제로 가는 곳) */
export const liveStops = (l: Pick<LockedTrip, "stops">) => l.stops.filter((x) => !x.cancelled);
/** 갈 곳이 남은 운행인가. [빼기]로 다 뺀 운행은 DB 에 '뺌' 표시로만 남고, 화면 · 집계에서는 없는 운행으로 본다 */
export const hasLive = (l: Pick<LockedTrip, "stops">) => l.stops.some((x) => !x.cancelled);

/** 견적번호 → [빼기]로 뺀 날짜 (확정 노선에 남은 표시로 안다) */
export function cancelledDates(locks: Locks): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [date, list] of Object.entries(locks)) for (const l of list) for (const x of l.stops) if (x.cancelled) for (const k of x.keys) out[k] = date;
  return out;
}

export const isLocked = (list: LockedTrip[], truckId?: string, tripNo?: number) =>
  !!truckId && tripNo != null && list.some((l) => l.truckId === truckId && l.tripNo === tripNo);

type AssignedTrip = PlannedVehicle & { truckId?: string; driverName?: string; capacityKg?: number; tripNo?: number; depotPick?: string };

/** trip 과, 같은 기사의 앞 노선들을 확정한다. 이미 확정된 노선은 그대로 둔다. */
/** lateOk: 배송지 id → [이대로 확정]한 이유 (약속을 못 지키는 곳). startOf: 지금 계산한 출발 시각 → 그 값으로 고정 */
export function lockTrip(
  list: LockedTrip[],
  all: AssignedTrip[],
  trip: AssignedTrip,
  stopById: Record<string, Stop>,
  lateOk: Record<string, string> = {},
  startOf?: (v: AssignedTrip) => number | undefined,
): LockedTrip[] {
  if (!trip.truckId || trip.tripNo == null) return list;
  const add = all.filter((v) => v.truckId === trip.truckId && v.tripNo != null && v.tripNo <= trip.tripNo! && !isLocked(list, v.truckId, v.tripNo));
  const next = list.slice();
  for (const v of add) {
    next.push({
      truckId: v.truckId!,
      driverName: v.driverName ?? v.truckId!,
      capacityKg: v.capacityKg ?? 5000,
      tripNo: v.tripNo!,
      regionId: v.regionId,
      stops: v.stops.map((s) => ({ keys: stopById[s.stopId] ? stopKeys(stopById[s.stopId]) : [], pieceKg: s.pieceKg, ...(lateOk[s.stopId] ? { lateOk: lateOk[s.stopId] } : {}) })),
      ...(startOf?.(v) != null ? { startMin: Math.round(startOf(v)!) } : {}),
      ...(v.depotPick ? { depotPick: v.depotPick } : {}),
    });
  }
  return next.sort((a, b) => a.truckId.localeCompare(b.truckId) || a.tripNo - b.tripNo);
}

/** 그 노선과 같은 기사의 뒤 노선 확정을 푼다. */
export function unlockTrip(list: LockedTrip[], truckId: string, tripNo: number): LockedTrip[] {
  return list.filter((l) => !(l.truckId === truckId && l.tripNo >= tripNo));
}

/**
 * 손으로 고친 뒤 확정 노선을 지금 노선에 맞춘다.
 * 확정 노선이 없어졌으면(마지막 곳을 옮겨 비면) 그 노선과 같은 기사의 뒤 노선 확정을 풀고,
 * 남아 있으면 방문 순서·실은 양을 지금 노선대로 바꾼다.
 */
export function refreshLocks(list: LockedTrip[], trips: AssignedTrip[], stopById: Record<string, Stop>): LockedTrip[] {
  const find = (l: LockedTrip) => trips.find((t) => t.truckId === l.truckId && t.tripNo === l.tripNo);
  let next = list;
  for (const l of list) if (!find(l)) next = unlockTrip(next, l.truckId, l.tripNo);
  return next.map((l) => {
    const v = find(l)!;
    // 이미 받은 [이대로 확정] 이유는 같은 배송지면 그대로 둔다
    const okOf = (keys: string[]) => l.stops.find((x) => x.lateOk && x.keys.some((k) => keys.includes(k)))?.lateOk;
    return {
      ...l,
      stops: v.stops.map((s) => {
        const keys = stopById[s.stopId] ? stopKeys(stopById[s.stopId]) : [];
        const ok = okOf(keys);
        return { keys, pieceKg: s.pieceKg, ...(ok ? { lateOk: ok } : {}) };
      }).concat(l.stops.filter((x) => x.cancelled)), // [빼기]로 뺀 곳 표시는 남긴다 (대기 목록 '빠짐에서 돌아옴')
    };
  });
}

/** 이 배송지가 들어 있는 확정 노선 (없으면 null) */
export function lockOfStop(list: LockedTrip[], s: Stop): LockedTrip | null {
  const keys = new Set(stopKeys(s));
  return list.find((l) => liveStops(l).some((x) => x.keys.some((k) => keys.has(k)))) ?? null;
}

/**
 * 확정 노선을 지금 배차 목록의 배송지로 되돌린다.
 * 배송지 하나라도 목록에 없으면(다른 날로 옮김 등) 그 노선과 같은 기사의 뒤 노선은 쓰지 않는다.
 */
export function resolveLocks(
  list: LockedTrip[],
  stops: Stop[],
): { trips: (PlannedVehicle & { truckId: string; driverName: string; capacityKg: number; tripNo: number; depotPick?: string })[]; kept: LockedTrip[]; dropped: number } {
  const idOfKey = new Map<string, string>();
  for (const s of stops) for (const k of stopKeys(s)) idOfKey.set(k, s.id);
  const broken = new Map<string, number>(); // 기사 → 처음 깨진 노선 번호
  for (const l of list.slice().sort((a, b) => a.tripNo - b.tripNo)) {
    // [빼기]로 뺀 곳은 목록에 없어도 된다 (대기 목록으로 돌아감). 다 뺀 운행은 깨진 것으로 보지 않는다
    const live = liveStops(l);
    const allFound = (live.length > 0 || l.stops.length > 0) && live.every((x) => x.keys.some((k) => idOfKey.has(k)));
    if (!allFound && !broken.has(l.truckId)) broken.set(l.truckId, l.tripNo);
  }
  const keep = list.filter((l) => !broken.has(l.truckId) || l.tripNo < broken.get(l.truckId)!);
  return {
    trips: keep.filter((l) => liveStops(l).length > 0).map((l) => ({
      id: `lock:${l.truckId}:${l.tripNo}`,
      regionId: l.regionId,
      type: `${Number((l.capacityKg / 1000).toFixed(1))}톤`,
      truckId: l.truckId,
      driverName: l.driverName,
      capacityKg: l.capacityKg,
      tripNo: l.tripNo,
      loadKg: liveStops(l).reduce((sum, x) => sum + x.pieceKg, 0),
      stops: liveStops(l).map((x) => ({ stopId: idOfKey.get(x.keys.find((k) => idOfKey.has(k))!)!, pieceKg: x.pieceKg })),
      ...(l.depotPick ? { depotPick: l.depotPick } : {}),
    })),
    kept: keep,
    dropped: list.length - keep.length,
  };
}

/**
 * 확정 노선에 실린 만큼 뺀 배송지 (나머지만 다시 배차한다).
 * 5톤이 넘어 나뉜 배송지는 확정 노선에 실린 조각만 빼고 남은 무게로 다시 묶는다.
 */
export function remainingStops(stops: Stop[], locked: { stops: { stopId: string; pieceKg: number }[] }[]): Stop[] {
  const lockedKg = new Map<string, number>();
  for (const t of locked) for (const s of t.stops) lockedKg.set(s.stopId, (lockedKg.get(s.stopId) ?? 0) + s.pieceKg);
  return stops.flatMap((s) => {
    const used = lockedKg.get(s.id) ?? 0;
    if (used === 0) return [s];
    const left = s.weightKg - used;
    return left > 0.5 ? [{ ...s, weightKg: left }] : [];
  });
}
