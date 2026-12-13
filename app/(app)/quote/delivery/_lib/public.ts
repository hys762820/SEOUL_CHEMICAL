// 배차가 다른 분야(홈 등)에 내놓는 값. 값만 돌려주고 화면 조각은 돌려주지 않는다.
// 서버에서만 부른다 (secret 키로 읽음). 로그인 확인은 부르는 화면이 한다 (requireAllowedUser).
// 이름이나 값을 바꿀 때는 홈 담당(minji)에게 먼저 알린다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isCancelled, kstDate } from "./driver-core";
import { cancelledSeqs, readLinkViews } from "./driver-link-db";
import { liveStopKeyOf, type RouteSnapshot } from "./driver-view";
import { dayDetail, type DeliveryTodayTrip, type DeliveryTodayStop } from "./home-summary";
import { hasLive, liveStops, type LockedTrip } from "./locks";
import { matchLocks, type LinkLite } from "./send-progress";

export type { DeliveryTodayStop, DeliveryTodayTrip } from "./home-summary";

/** 홈 '배차' 칸에 보여 줄 오늘 배차 요약 */
export type DeliveryToday = {
  /** 오늘 날짜 (서울, YYYY-MM-DD) */
  date: string;
  /** 누르면 갈 배차 화면 주소 */
  href: string;
  /** 배차를 확정했는지. false 면 화면에 "아직 배차 안 함" */
  planned: boolean;
  /** 오늘 배송 노선 수 */
  routes: number;
  /** 오늘 배송할 곳 수 */
  stops: number;
  /** 배송 끝난 곳 수 */
  done: number;
  /** 배송 못 한 곳 수 (일정 변경으로 뺀 곳은 세지 않음) */
  failed: number;
  /** 기사님께 안 보낸 노선 수 (보낸 뒤 바뀌어 다시 보내야 하는 노선 포함) */
  unsent: number;
  /** 곳마다 시각 · 상태 (시각 순, 기사님께 보낸 노선만). 배송 시간대 줄 · 배송지별 시간 */
  stops_?: DeliveryTodayStop[];
  /** 기사별 회전 (기사 · 회전 순). 기사별 진행 */
  trips_?: DeliveryTodayTrip[];
  /** 내일부터 7일 안의 예정 배차 (확정 운행이 있는 날, 날짜 순). 없으면 []. getDeliveryToday 는 늘 채운다 (선택 칸인 건 홈 예시 값 때문, 2026-12-10 홈 요청) */
  upcoming?: DeliveryUpcoming[];
};

/** 예정 배차 하루: 운행 수 · 배송할 곳 수 · 기사님께 안 보낸 운행 수(보낸 뒤 바뀐 것 포함) */
export type DeliveryUpcoming = { date: string; routes: number; stops: number; unsent: number };

type LockRow = { delivery_date: string; truck_id: string; trip_no: number; driver_name: string; capacity_kg: number; region_id: string; stops: LockedTrip["stops"] };
type LinkRow = { token: string; trip_id: string; truck_id: string | null; route: RouteSnapshot };
type StatusRow = { token: string; seq: number; done_at: string | null; failed_at: string | null; fail_reason: string | null };

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
  return (res.data ?? []) as T;
}

/** [빼기]로 모든 곳을 뺀 운행은 세지 않는다 */
const liveRow = (r: LockRow) => hasLive({ stops: r.stops ?? [] });

const lockOf = (r: LockRow): LockedTrip => ({ truckId: r.truck_id, driverName: r.driver_name, capacityKg: r.capacity_kg, tripNo: r.trip_no, regionId: r.region_id, stops: r.stops ?? [] });

/** 서울 날짜 + n일 */
function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 그날 요약 (확정 노선 · 보낸 링크 · 진행) */
async function daySummary(date: string, lockRows: LockRow[]) {
  const db = createSupabaseAdminClient();
  const locks = lockRows.map(lockOf);
  // [임시] 관리자 모드 '🎲 샘플'의 시험 기사(preview-sample.ts)는 세지 않는다
  const links = must<LinkRow[]>(await db.from("quote_delivery_driver_links").select("token, trip_id, truck_id, route").eq("delivery_date", date), "기사 링크 읽기").filter(
    (l) => l.truck_id !== "preview-sample-driver",
  );
  const statuses = links.length
    ? must<StatusRow[]>(await db.from("quote_delivery_stop_status").select("token, seq, done_at, failed_at, fail_reason").in("token", links.map((l) => l.token)), "배송 진행 읽기")
    : [];
  // [빼기]로 뺀 곳은 노선 비교에서 뺀다 (확정 노선도 뺀 곳을 빼고 본다)
  const cut = new Map<string, Set<number>>();
  for (const s of statuses) if (s.failed_at && isCancelled(s.fail_reason)) (cut.get(s.token) ?? cut.set(s.token, new Set()).get(s.token)!).add(s.seq);
  const lite: LinkLite[] = links.map((l) => ({ token: l.token, tripId: l.trip_id, truckId: l.truck_id, stopKey: liveStopKeyOf(l.route?.stops ?? [], cut.get(l.token)) }));
  const match = matchLocks(locks, lite);
  const cancelled = statuses.filter((s) => isCancelled(s.fail_reason)).length;
  // 확정 노선이 기준. 확정 없이 링크만 있으면 링크로 센다
  const routes = locks.length || links.length;
  const stops = locks.length ? locks.reduce((n, l) => n + liveStops(l).length, 0) : statuses.length - cancelled;
  // 곳별 시각 · 기사별 회전 (못 읽어도 위 숫자는 보여 준다)
  const views = links.length ? await readLinkViews(date).catch(() => null) : [];
  const detail = views ? dayDetail(match.unsent, views, new Set(match.changed.keys())) : null;
  return {
    routes,
    stops,
    done: statuses.filter((s) => s.done_at && !s.failed_at).length,
    failed: statuses.filter((s) => s.failed_at && !isCancelled(s.fail_reason)).length,
    unsent: match.unsent.length + match.changed.size,
    ...(detail ?? {}),
  };
}

/** 예정 배차 (날짜마다 확정 운행 · 보낸 링크만 비교, 진행은 안 읽음) */
async function upcomingDays(lockRows: LockRow[]): Promise<DeliveryUpcoming[]> {
  const dates = [...new Set(lockRows.map((r) => r.delivery_date))].sort();
  if (!dates.length) return [];
  const db = createSupabaseAdminClient();
  const links = must<(LinkRow & { delivery_date: string })[]>(
    await db.from("quote_delivery_driver_links").select("token, trip_id, truck_id, route, delivery_date").in("delivery_date", dates),
    "기사 링크 읽기",
  ).filter((l) => l.truck_id !== "preview-sample-driver");
  const cut = await cancelledSeqs(links.map((l) => l.token)).catch(() => new Map<string, Set<number>>());
  return dates.map((date) => {
    const locks = lockRows.filter((r) => r.delivery_date === date).map(lockOf);
    const lite: LinkLite[] = links.filter((l) => l.delivery_date === date).map((l) => ({ token: l.token, tripId: l.trip_id, truckId: l.truck_id, stopKey: liveStopKeyOf(l.route?.stops ?? [], cut.get(l.token)) }));
    const match = matchLocks(locks, lite);
    return { date, routes: locks.length, stops: locks.reduce((n, l) => n + liveStops(l).length, 0), unsent: match.unsent.length + match.changed.size };
  });
}

/** 오늘(서울) 배차 요약: 노선·배송할 곳·끝난 곳·못 한 곳·안 보낸 노선 + 곳별 시각 · 기사별 회전, 그리고 내일부터 7일 안 예정 배차 */
export async function getDeliveryToday(): Promise<DeliveryToday> {
  const date = kstDate(Date.now());
  const db = createSupabaseAdminClient();
  const lockRows = must<LockRow[]>(
    await db.from("quote_delivery_locks").select("delivery_date, truck_id, trip_no, driver_name, capacity_kg, region_id, stops").gte("delivery_date", date).lte("delivery_date", addDays(date, 7)),
    "확정 운행 읽기",
  ).filter(liveRow);
  const [today, upcoming] = await Promise.all([
    daySummary(date, lockRows.filter((r) => r.delivery_date === date)),
    upcomingDays(lockRows.filter((r) => r.delivery_date > date)),
  ]);
  return { date, href: "/quote/delivery", planned: today.routes > 0, ...today, upcoming };
}
