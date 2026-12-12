// 홈 '오늘 배차' 칸에 내놓는 곳별 시각 · 기사별 회전 계산 (DB 없이, public.ts 가 부른다)

import { hhmm, isCancelled } from "./driver-core";
import type { OfficeLinkView } from "./driver-view";
import { tonLabel } from "./fleet";
import type { LockedTrip } from "./locks";

/** 배송 시간대 한 곳 (홈 DeliveryStop 과 같은 모양). time = 끝난 · 못 한 시각, 남은 곳은 도착 예정 */
export type DeliveryTodayStop = { time: string; place: string; status: "done" | "failed" | "pending"; driver?: string };
/** 기사별 회전 하나 (홈 DeliveryTrip 과 같은 모양) */
export type DeliveryTodayTrip = {
  driver: string;
  /** 차 크기. 예: "5톤" */
  vehicle: string;
  /** 그 기사의 몇 번째 회전 */
  trip: number;
  stops: number;
  done: number;
  failed: number;
  status: "ready" | "driving" | "finished";
  /** 기사님께 보냈는지 (보낸 뒤 바뀌어 다시 보내야 하면 false) */
  sent: boolean;
  /** 다음 배송 (끝났으면 null) */
  next: { time: string; place: string } | null;
};

/** 보낸 링크 + 아직 안 보낸 확정 노선(unsent) → 곳별 시각 · 기사별 회전. changed = 보낸 뒤 바뀐 링크 token */
export function dayDetail(unsent: LockedTrip[], views: OfficeLinkView[], changed: Set<string>): { stops_: DeliveryTodayStop[]; trips_: DeliveryTodayTrip[] } {
  const stops_: DeliveryTodayStop[] = [];
  const trips_: DeliveryTodayTrip[] = [];
  // 회전 순서를 정할 출발 예정 시각 (안 보낸 노선은 확정 회전 번호를 그대로 씀)
  const startOf = new Map<DeliveryTodayTrip, number>();
  for (const v of views) {
    const live = v.stops.filter((s) => !isCancelled(s.failReason));
    for (const s of live) {
      const failed = s.failedAt != null;
      const at = failed ? s.failedAt : s.doneAt ?? s.eta;
      if (at == null) continue;
      stops_.push({ time: hhmm(at), place: s.apt, status: failed ? "failed" : s.doneAt != null ? "done" : "pending", driver: v.driver });
    }
    const left = live.find((s) => s.doneAt == null && s.failedAt == null);
    const trip: DeliveryTodayTrip = {
      driver: v.driver,
      vehicle: tonLabel(v.ton * 1000),
      trip: 0,
      stops: live.length,
      done: live.filter((s) => s.doneAt != null && s.failedAt == null).length,
      failed: live.filter((s) => s.failedAt != null).length,
      status: v.allDone || !left ? "finished" : v.departedAt != null ? "driving" : "ready",
      sent: !changed.has(v.token),
      next: left && left.eta != null ? { time: hhmm(left.eta), place: left.apt } : null,
    };
    trips_.push(trip);
    startOf.set(trip, v.plannedStart);
  }
  // 확정했지만 아직 안 보낸 노선: 시각 · 곳 이름을 모르니 기사별 진행에만 (출발 전 · 미전달)
  for (const l of unsent) {
    trips_.push({ driver: l.driverName, vehicle: tonLabel(l.capacityKg), trip: l.tripNo, stops: l.stops.length, done: 0, failed: 0, status: "ready", sent: false, next: null });
  }
  // 회전 번호: 같은 기사 안에서 출발 순서 (보낸 링크), 안 보낸 노선은 확정 회전 번호
  const byDriver = new Map<string, DeliveryTodayTrip[]>();
  for (const t of trips_) byDriver.set(t.driver, [...(byDriver.get(t.driver) ?? []), t]);
  const start = (t: DeliveryTodayTrip) => startOf.get(t) ?? Infinity;
  for (const list of byDriver.values()) {
    list.sort((a, b) => (a.trip && b.trip ? a.trip - b.trip : start(a) - start(b)));
    list.forEach((t, i) => (t.trip ||= i + 1));
  }
  trips_.sort((a, b) => a.driver.localeCompare(b.driver, "ko") || a.trip - b.trip);
  stops_.sort((a, b) => a.time.localeCompare(b.time));
  return { stops_, trips_ };
}

