// 배차 결과 진행 줄: 배차 확정 → 기사에게 보냄 → 관리자 모드.
// 노선마다 기사 링크가 있는지, 있으면 지금 노선과 같은지(배송지·순서) 본다.

import { stopKeyOf } from "./driver-view";
import { hasLive, liveStops, type LockedTrip } from "./locks";
import type { RoutedVehicle, Stop } from "./types";

/** 링크 중 진행 줄에 필요한 것만 */
export type LinkLite = { token: string; tripId: string; truckId: string | null; stopKey: string; departed?: boolean };

/** none = 안 보냄 · sent = 보냄 · changed = 보낸 뒤 노선이 바뀜 (다시 보내야 함) */
export type SendState = "none" | "sent" | "changed";

/** 노선의 배송지·순서 열쇠 (링크의 stopKey 와 같은 모양) */
export function routeKey(v: RoutedVehicle, stopById: Record<string, Stop>): string {
  return stopKeyOf(v.stops.map((s) => ({ quoteNos: (stopById[s.stopId]?.orders ?? []).map((o) => o.quoteNo).filter(Boolean) })));
}

export function sendStateOf(v: RoutedVehicle, links: LinkLite[], stopById: Record<string, Stop>): { state: SendState; link: LinkLite | null } {
  const key = routeKey(v, stopById);
  // 같은 기사에게 같은 노선이 이미 갔으면 보낸 것으로 본다 (다시 배차해 노선 이름이 바뀌어도)
  const same = links.find((l) => l.stopKey === key && (l.tripId === v.id || (!!v.truckId && l.truckId === v.truckId)));
  if (same) return { state: "sent", link: same };
  const old = links.find((l) => l.tripId === v.id);
  return old ? { state: "changed", link: old } : { state: "none", link: null };
}

export type Progress = { total: number; locked: number; sent: number; changed: number };

export function progressOf(routed: RoutedVehicle[], links: LinkLite[], stopById: Record<string, Stop>): Progress {
  const states = routed.map((v) => sendStateOf(v, links, stopById).state);
  return {
    total: routed.length,
    locked: routed.filter((v) => v.locked).length,
    sent: states.filter((s) => s === "sent").length,
    changed: states.filter((s) => s === "changed").length,
  };
}

const lockKey = (l: LockedTrip) => stopKeyOf(liveStops(l).map((s) => ({ quoteNos: s.keys.filter((k) => !k.startsWith("row-")) })));
const quotesOfKey = (key: string) => new Set(key.split(/[/+]/).filter(Boolean));

/**
 * 관리자 모드: 확정 노선과 보낸 링크 맞춰 보기.
 * unsent = 확정했지만 아직 안 보낸 노선, changed = 보낸 뒤 바뀐 링크(토큰 → 지금 확정 노선).
 * 같은 기사이고 견적이 하나라도 겹치면 같은 노선이 바뀐 것으로 본다.
 */
export function matchLocks(locks: LockedTrip[], links: LinkLite[]): { unsent: LockedTrip[]; changed: Map<string, LockedTrip> } {
  const keys = new Set(links.map((l) => l.stopKey));
  const unsent: LockedTrip[] = [];
  const changed = new Map<string, LockedTrip>();
  for (const lock of locks) {
    // [빼기]로 다 뺀 운행은 보낼 것이 없다
    if (!hasLive(lock)) continue;
    const key = lockKey(lock);
    if (keys.has(key)) continue;
    const mine = quotesOfKey(key);
    const old = links.find((l) => !changed.has(l.token) && l.truckId === lock.truckId && [...quotesOfKey(l.stopKey)].some((q) => mine.has(q)));
    if (old) changed.set(old.token, lock);
    else unsent.push(lock);
  }
  return { unsent, changed };
}

/** 관리자 모드: 확정했지만 아직 기사에게 안 보낸 노선 */
export const unsentLocks = (locks: LockedTrip[], links: LinkLite[]): LockedTrip[] => matchLocks(locks, links).unsent;
