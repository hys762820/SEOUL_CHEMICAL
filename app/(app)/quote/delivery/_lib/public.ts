// 배차가 다른 분야(홈 등)에 내놓는 값. 값만 돌려주고 화면 조각은 돌려주지 않는다.
// 서버에서만 부른다 (secret 키로 읽음). 로그인 확인은 부르는 화면이 한다 (requireAllowedUser).
// 이름이나 값을 바꿀 때는 홈 담당(minji)에게 먼저 알린다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isCancelled, kstDate } from "./driver-core";
import { stopKeyOf, type RouteSnapshot } from "./driver-view";
import type { LockedTrip } from "./locks";
import { matchLocks, type LinkLite } from "./send-progress";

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
};

type LockRow = { truck_id: string; trip_no: number; driver_name: string; capacity_kg: number; region_id: string; stops: LockedTrip["stops"] };
type LinkRow = { token: string; trip_id: string; truck_id: string | null; route: RouteSnapshot };
type StatusRow = { token: string; done_at: string | null; failed_at: string | null; fail_reason: string | null };

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
  return (res.data ?? []) as T;
}

/** 오늘(서울) 배차 요약: 노선·배송할 곳·끝난 곳·못 한 곳·안 보낸 노선 */
export async function getDeliveryToday(): Promise<DeliveryToday> {
  const date = kstDate(Date.now());
  const db = createSupabaseAdminClient();
  const [lockRes, linkRes] = await Promise.all([
    db.from("quote_delivery_locks").select("truck_id, trip_no, driver_name, capacity_kg, region_id, stops").eq("delivery_date", date),
    db.from("quote_delivery_driver_links").select("token, trip_id, truck_id, route").eq("delivery_date", date),
  ]);
  const locks: LockedTrip[] = must<LockRow[]>(lockRes, "확정 운행 읽기").map((r) => ({
    truckId: r.truck_id,
    driverName: r.driver_name,
    capacityKg: r.capacity_kg,
    tripNo: r.trip_no,
    regionId: r.region_id,
    stops: r.stops ?? [],
  }));
  // [임시] 관리자 모드 '🎲 샘플'의 시험 기사(preview-sample.ts)는 세지 않는다
  const links = must<LinkRow[]>(linkRes, "기사 링크 읽기").filter((l) => l.truck_id !== "preview-sample-driver");
  const statuses = links.length
    ? must<StatusRow[]>(
        await db.from("quote_delivery_stop_status").select("token, done_at, failed_at, fail_reason").in("token", links.map((l) => l.token)),
        "배송 진행 읽기",
      )
    : [];

  const lite: LinkLite[] = links.map((l) => ({ token: l.token, tripId: l.trip_id, truckId: l.truck_id, stopKey: stopKeyOf(l.route?.stops ?? []) }));
  const match = matchLocks(locks, lite);
  const cancelled = statuses.filter((s) => isCancelled(s.fail_reason)).length;
  // 확정 노선이 기준. 확정 없이 링크만 있으면 링크로 센다
  const routes = locks.length || links.length;
  const stops = locks.length ? locks.reduce((n, l) => n + l.stops.length, 0) : statuses.length - cancelled;

  return {
    date,
    href: "/quote/delivery",
    planned: routes > 0,
    routes,
    stops,
    done: statuses.filter((s) => s.done_at && !s.failed_at).length,
    failed: statuses.filter((s) => s.failed_at && !isCancelled(s.fail_reason)).length,
    unsent: match.unsent.length + match.changed.size,
  };
}
