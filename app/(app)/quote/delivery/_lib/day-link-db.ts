// 기사 하루 링크 (표 quote_delivery_day_links). 서버에서만 부른다 (secret 키).
// 하루 링크 → 그 기사의 그날 노선 링크 중 아직 안 끝난 첫 노선. 다 끝났으면 마지막 노선.
// 노선 링크가 바뀌어(새 토큰) 다시 만들어져도 기사·날짜로 찾으므로 하루 링크는 그대로 쓴다.
// 지난 하루 링크는 driver-link-db.ts createLink 에서 노선 링크와 같이 지운다.

import { randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const TABLE = "quote_delivery_day_links";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
  return (res.data ?? []) as T;
}

/** 기사·날짜의 하루 링크 (없으면 만든다). created: 이번에 새로 만들었는지 */
export async function ensureDayLink(date: string, truckId: string, by: string): Promise<{ token: string; created: boolean }> {
  const db = createSupabaseAdminClient();
  const found = must<{ token: string }[]>(await db.from(TABLE).select("token").eq("delivery_date", date).eq("truck_id", truckId), "하루 링크 찾기");
  if (found[0]) return { token: found[0].token, created: false };
  const drivers = must<{ name: string }[]>(await db.from("quote_delivery_drivers").select("name").eq("id", truckId), "기사 읽기");
  if (!drivers[0]) throw new Error("기사 관리에 없는 기사입니다");
  const token = randomBytes(16).toString("hex");
  const ins = await db.from(TABLE).insert({ token, delivery_date: date, truck_id: truckId, driver_name: drivers[0].name, created_by: by });
  if (ins.error) {
    // 동시에 두 번 눌러 이미 생겼으면 그것을 쓴다
    const again = must<{ token: string }[]>(await db.from(TABLE).select("token").eq("delivery_date", date).eq("truck_id", truckId), "하루 링크 찾기");
    if (again[0]) return { token: again[0].token, created: false };
    throw new Error(`하루 링크 만들기 실패: ${ins.error.message}`);
  }
  return { token, created: true };
}

/** [임시 · 나중에 지움] 관리자 모드 '기사님 화면 보기': 그 날짜 하루 링크 (기사 이름 순) */
export async function listDayLinks(date: string): Promise<{ truckId: string; driverName: string; token: string }[]> {
  const db = createSupabaseAdminClient();
  return must<{ truck_id: string; driver_name: string; token: string }[]>(
    await db.from(TABLE).select("truck_id, driver_name, token").eq("delivery_date", date),
    "하루 링크 읽기",
  )
    .map((r) => ({ truckId: r.truck_id, driverName: r.driver_name, token: r.token }))
    .sort((a, b) => a.driverName.localeCompare(b.driverName));
}

/** 기사·날짜의 노선 링크 토큰 (출발 순) */
export async function dayTripTokens(date: string, truckId: string): Promise<string[]> {
  const db = createSupabaseAdminClient();
  return must<{ token: string; planned_start: string | null; trip_id: string }[]>(
    await db.from("quote_delivery_driver_links").select("token, planned_start, trip_id").eq("delivery_date", date).eq("truck_id", truckId),
    "운행 링크 읽기",
  )
    .sort((a, b) => (a.planned_start ?? "").localeCompare(b.planned_start ?? "") || a.trip_id.localeCompare(b.trip_id))
    .map((l) => l.token);
}

/** 하루 링크인지 보고, 맞으면 지금 보여 줄 노선 링크와 몇 번째 노선인지 */
export async function resolveDayLink(token: string): Promise<{ tripToken: string; n: number; total: number; hasNext: boolean } | { error: string } | null> {
  const db = createSupabaseAdminClient();
  const day = must<{ delivery_date: string; truck_id: string }[]>(await db.from(TABLE).select("delivery_date, truck_id").eq("token", token), "하루 링크 읽기")[0];
  if (!day) return null;
  const links = must<{ token: string; planned_start: string | null; trip_id: string }[]>(
    await db.from("quote_delivery_driver_links").select("token, planned_start, trip_id").eq("delivery_date", day.delivery_date).eq("truck_id", day.truck_id),
    "운행 링크 읽기",
  ).sort((a, b) => (a.planned_start ?? "").localeCompare(b.planned_start ?? "") || a.trip_id.localeCompare(b.trip_id));
  if (!links.length) return { error: "지금 배정된 운행이 없습니다 (취소됐거나 아직 안 보냄). 사무실에 문의하세요." };
  const status = must<{ token: string; done_at: string | null; failed_at: string | null }[]>(
    await db.from("quote_delivery_stop_status").select("token, done_at, failed_at").in("token", links.map((l) => l.token)),
    "배송 진행 읽기",
  );
  const finished = (t: string) => {
    const rows = status.filter((s) => s.token === t);
    return rows.length > 0 && rows.every((s) => s.done_at || s.failed_at);
  };
  const i = links.findIndex((l) => !finished(l.token));
  const at = i < 0 ? links.length - 1 : i;
  return { tripToken: links[at].token, n: at + 1, total: links.length, hasNext: at < links.length - 1 };
}

/** 하루 링크 → 그날 노선 링크 토큰 (출발 순). 하루 링크가 아니면 null (기사 화면 '오늘 일정') */
export async function dayLinkTokens(token: string): Promise<string[] | null> {
  const db = createSupabaseAdminClient();
  const day = must<{ delivery_date: string; truck_id: string }[]>(await db.from(TABLE).select("delivery_date, truck_id").eq("token", token), "하루 링크 읽기")[0];
  return day ? dayTripTokens(day.delivery_date, day.truck_id) : null;
}
