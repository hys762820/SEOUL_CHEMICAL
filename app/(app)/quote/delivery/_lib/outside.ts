// 다른 곳(이력관리 등)에서 바뀐 납품 일정 중 '이미 배차된 건'을 찾는다.
// 이미 배차됨 = 지금 화면의 배차 결과에 있거나, 확정 노선(어느 날짜든)에 있음. 기사 링크는 서버에서 따로 찾는다 (driver-link-db.ts).
// 날짜가 노선 날짜와 달라졌으면 노선에서 빼야 하는 건(dateMoved)이다. 희망 시간·담당자만 바뀐 건은 알리기만 한다.

import { tripLabel } from "./trip-label";
import { formatDate } from "../../../../../lib/shared/date-format";
import { stopKeys } from "./confirmations";
import { cancelledDates, liveStops, type LockedTrip, type Locks } from "./locks";
import type { OutsideChange, StoreSnapshot } from "./store";
import type { RoutedVehicle, Stop } from "./types";

export type Affected = {
  quoteNo: string;
  stopId: string;
  apt: string;
  /** 예: "날짜 12/5 → 12/6 · 희망 시간 바뀜" */
  what: string;
  /** 노선 날짜와 달라짐 → 노선에서 빼야 함 */
  dateMoved: boolean;
  /** 지금 화면 배차 결과에서의 자리 */
  inRoute: { tripId: string; label: string } | null;
  /** 확정 노선 */
  inLock: { date: string; truckId: string; tripNo: number; label: string } | null;
};

export const md = (d: string | null | undefined) => {
  if (!d) return "없음";
  return formatDate(d);
};

export function findAffected(p: {
  change: OutsideChange;
  before: StoreSnapshot;
  after: StoreSnapshot;
  stops: Stop[];
  routed: RoutedVehicle[] | null;
  /** 화면 배차 결과의 날짜 */
  routeDate: string;
  locks: Locks;
}): Affected[] {
  const { change, before, after } = p;
  const quotes = [...new Set([...change.dates, ...change.windows, ...change.contacts])];
  const out: Affected[] = [];
  // 관리자 모드 [빼기]로 대기 목록에 돌아간 곳: 배송일이 지워진 것이 정상이라 알리지 않는다
  const cut = cancelledDates(after.locks);
  for (const q of quotes) {
    if (cut[q] && !after.dates[q]) continue;
    const s = p.stops.find((x) => stopKeys(x).includes(q));
    if (!s) continue;
    let inRoute: Affected["inRoute"] = null;
    for (const v of p.routed ?? []) {
      const i = v.stops.findIndex((x) => x.stopId === s.id);
      if (i >= 0) {
        inRoute = { tripId: v.id, label: `${v.driverName ?? tripLabel(v.id)} ${v.tripNo ?? 1}번째 운행의 ${i + 1}번째 곳` };
        break;
      }
    }
    let inLock: Affected["inLock"] = null;
    for (const [date, list] of Object.entries(p.locks)) {
      const l: LockedTrip | undefined = list.find((x) => liveStops(x).some((y) => y.keys.includes(q)));
      if (l) {
        inLock = { date, truckId: l.truckId, tripNo: l.tripNo, label: `${md(date)} ${l.driverName} ${l.tripNo}번째 운행 (확정)` };
        break;
      }
    }
    if (!inRoute && !inLock) continue;
    const parts: string[] = [];
    let dateMoved = false;
    if (change.dates.includes(q)) {
      parts.push(`날짜 ${md(before.dates[q])} → ${md(after.dates[q])}`);
      const newDate = after.dates[q] ?? null;
      dateMoved = (!!inRoute && newDate !== p.routeDate) || (!!inLock && newDate !== inLock.date);
    }
    // 날짜만 바뀌었고 그 날짜가 이미 든 노선 날짜와 같으면(지워졌다 되돌아온 것 등) 할 일이 없으니 알리지 않는다
    if (!dateMoved && !change.windows.includes(q) && !change.contacts.includes(q)) continue;
    if (change.windows.includes(q)) parts.push("희망 시간 바뀜");
    if (change.contacts.includes(q)) parts.push("담당자 바뀜");
    out.push({ quoteNo: q, stopId: s.id, apt: s.apartment, what: parts.join(" · "), dateMoved, inRoute, inLock });
  }
  return out;
}
