// 배차 저장: DB 에만 저장한다 (브라우저에는 사본을 두지 않음). 열쇠는 견적번호.
// 화면은 상태를 바꾸고, 바뀐 것만 골라(diffStore) 서버로 보낸다.
// 견적번호가 없는 줄(엑셀 행 번호 "row-…"로 대신한 것)은 다시 올리면 번호가 바뀌므로 DB 에 저장하지 않는다.

import type { Confirmations } from "./confirmations";
import type { Driver } from "./fleet";
import type { LockedTrip, Locks } from "./locks";
import type { SavedFix, SavedFixes } from "./fixes";
import type { SavedWindows, TimeWindow } from "./time-window";

export type StoreSnapshot = {
  /** 견적번호 → 배송일 YYYY-MM-DD */
  dates: Record<string, string>;
  windows: SavedWindows;
  /** 견적번호 → 배송지 담당자 (배차에서 직접 적은 것). 예전 저장에는 없을 수 있다 */
  contacts?: Record<string, string>;
  /** 견적번호 → [주소 확인 필요]에서 고친 주소·무게·하차 방식. 예전 저장에는 없을 수 있다 */
  fixes?: SavedFixes;
  /** 견적번호 → true: 관공서로 표시한 곳. 예전 저장에는 없을 수 있다 */
  gov?: Record<string, true>;
  locks: Locks;
  drivers: Driver[];
};

export type StoreChanges = {
  dates: { set: { quoteNo: string; date: string }[]; remove: string[] };
  windows: { set: { quoteNo: string; window: TimeWindow }[]; remove: string[] };
  contacts: { set: { quoteNo: string; name: string }[]; remove: string[] };
  /** 예전 화면은 보내지 않을 수 있다 */
  fixes?: { set: { quoteNo: string; fix: SavedFix }[]; remove: string[] };
  /** 관공서 표시를 켠 · 끈 견적번호. 예전 화면은 보내지 않을 수 있다 */
  gov?: { set: string[]; remove: string[] };
  /** 바뀐 날짜의 확정 노선 전체 (빈 배열이면 그 날짜 확정 노선을 모두 지움) */
  locks: Record<string, LockedTrip[]>;
  /** 바뀌었으면 기사 목록 전체 (이름·톤수·주 방면·오늘 나옴만 쓴다. 연락처·차량 정보는 기사 관리에서) */
  drivers: Driver[] | null;
  /** 화면에서 지운 기사 id (마지막으로 맞춘 목록에 있다가 없어진 것만 지운다) */
  driversRemoved: string[];
};

export const isQuoteNo = (k: string) => !!k && !k.startsWith("row-");

export function datesOf(c: Confirmations): Record<string, string> {
  return Object.fromEntries(Object.entries(c).filter(([k]) => isQuoteNo(k)).map(([k, v]) => [k, v.date]));
}

// 약속 시간은 DB 에서 읽을 때 exact 가 false 면 빠지므로, 비교할 때 같은 모양으로 맞춘다 (안 그러면 늘 '바뀜'으로 보인다)
const norm = (v: unknown): unknown =>
  v && typeof v === "object" && "from" in v && "to" in v
    ? (v as { exact?: boolean }).exact
      ? { from: (v as { from: unknown }).from, to: (v as { to: unknown }).to, exact: true }
      : { from: (v as { from: unknown }).from, to: (v as { to: unknown }).to }
    : v;
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

function diffMap<V>(prev: Record<string, V>, next: Record<string, V>) {
  const set = Object.keys(next).filter((k) => isQuoteNo(k) && !same(prev[k], next[k]));
  const remove = Object.keys(prev).filter((k) => isQuoteNo(k) && !(k in next));
  return { set, remove };
}

/** prev(마지막으로 DB 에 맞춘 것) → next(지금 화면)에서 바뀐 것 */
export function diffStore(prev: StoreSnapshot, next: StoreSnapshot): StoreChanges {
  const d = diffMap(prev.dates, next.dates);
  const w = diffMap(prev.windows, next.windows);
  const pc = prev.contacts ?? {};
  const nc = next.contacts ?? {};
  const ct = diffMap(pc, nc);
  const pf = prev.fixes ?? {};
  const nf = next.fixes ?? {};
  const fx = diffMap(pf, nf);
  const gv = diffMap(prev.gov ?? {}, next.gov ?? {});
  const lockDates = new Set([...Object.keys(prev.locks), ...Object.keys(next.locks)]);
  const locks: Record<string, LockedTrip[]> = {};
  for (const date of lockDates) if (!same(prev.locks[date] ?? [], next.locks[date] ?? [])) locks[date] = next.locks[date] ?? [];
  return {
    dates: { set: d.set.map((quoteNo) => ({ quoteNo, date: next.dates[quoteNo] })), remove: d.remove },
    windows: { set: w.set.map((quoteNo) => ({ quoteNo, window: next.windows[quoteNo] })), remove: w.remove },
    contacts: { set: ct.set.map((quoteNo) => ({ quoteNo, name: nc[quoteNo] })), remove: ct.remove },
    fixes: { set: fx.set.map((quoteNo) => ({ quoteNo, fix: nf[quoteNo] })), remove: fx.remove },
    gov: gv,
    locks,
    drivers: same(prev.drivers, next.drivers) ? null : next.drivers,
    driversRemoved: prev.drivers.map((d) => d.id).filter((id) => !next.drivers.some((d) => d.id === id)),
  };
}

export const isEmptyChange = (c: StoreChanges) =>
  !c.dates.set.length &&
  !c.dates.remove.length &&
  !c.windows.set.length &&
  !c.windows.remove.length &&
  !c.contacts.set.length &&
  !c.contacts.remove.length &&
  !c.fixes?.set.length &&
  !c.fixes?.remove.length &&
  !c.gov?.set.length &&
  !c.gov?.remove.length &&
  !Object.keys(c.locks).length &&
  !c.drivers &&
  !c.driversRemoved.length;

/** 견적번호 → 배송일 을 화면에서 쓰는 모양(확정 시각 포함)으로 */
export function toConfirmations(dates: Record<string, string>, prev: Confirmations): Confirmations {
  const at = new Date().toISOString();
  return Object.fromEntries(Object.entries(dates).map(([k, date]) => [k, prev[k]?.date === date ? prev[k] : { date, at }]));
}

export type OutsideChange = { dates: string[]; windows: string[]; contacts: string[] };

/**
 * 마지막으로 DB 에 맞춘 값(synced)과 지금 DB(fresh)를 비교해, 다른 곳(이력관리 등)에서 바뀐 견적번호를 돌려준다.
 * 내가 이 화면에서 저장한 것은 synced 에도 들어가므로 잡히지 않는다. 확정 노선·기사 목록은 보지 않는다.
 */
export function outsideChanges(synced: StoreSnapshot, fresh: StoreSnapshot): OutsideChange {
  const keys = <V,>(a: Record<string, V>, b: Record<string, V>) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => isQuoteNo(k) && !same(a[k], b[k]));
  return {
    dates: keys(synced.dates, fresh.dates),
    windows: keys(synced.windows, fresh.windows),
    contacts: keys(synced.contacts ?? {}, fresh.contacts ?? {}),
  };
}

export const outsideCount = (c: OutsideChange) => new Set([...c.dates, ...c.windows, ...c.contacts]).size;

/** 바뀐 견적번호만 DB 값으로 바꾼다 (DB 에서 지워졌으면 화면에서도 지움) */
export function takeFrom<V>(screen: Record<string, V>, fresh: Record<string, V>, keys: string[]): Record<string, V> {
  const next = { ...screen };
  for (const k of keys) {
    if (k in fresh) next[k] = fresh[k];
    else delete next[k];
  }
  return next;
}
