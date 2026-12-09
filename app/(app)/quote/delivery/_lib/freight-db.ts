// 서버에서만 쓴다. secret 키로 운반비 표(quote_delivery_freight)를 읽고 쓴다. 규칙은 freight.ts
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { LockedTrip } from "./locks";
import { historyFreight, type FreightRoute } from "./freight";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 그날 기사님(차)별 운반비 총액 (truckId → 원) */
export async function readFreight(date: string): Promise<Record<string, number>> {
  if (!DATE.test(date)) throw new Error("날짜가 올바르지 않습니다");
  const db = createSupabaseAdminClient();
  const rows = must<{ truck_id: string; amount: number }[]>(
    await db.from("quote_delivery_freight").select("truck_id, amount").eq("delivery_date", date),
    "운반비 읽기",
  );
  return Object.fromEntries(rows.map((r) => [r.truck_id, r.amount]));
}

/** 운반비 저장. amount = null 이면 지운다 */
export async function writeFreight(date: string, truckId: string, amount: number | null, by: string): Promise<void> {
  if (!DATE.test(date)) throw new Error("날짜가 올바르지 않습니다");
  if (!truckId || truckId.length > 100) throw new Error("기사님을 찾지 못했습니다");
  const db = createSupabaseAdminClient();
  if (amount == null) {
    must(await db.from("quote_delivery_freight").delete().eq("delivery_date", date).eq("truck_id", truckId), "운반비 지우기");
    return;
  }
  if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) throw new Error("운반비 금액이 올바르지 않습니다");
  must(
    await db.from("quote_delivery_freight").upsert({ delivery_date: date, truck_id: truckId, amount, updated_at: new Date().toISOString(), updated_by: by }),
    "운반비 저장",
  );
}

/** 배차 이력: 기록마다 배송지 몫과 그날 총액 (읽을 때 계산) */
export async function freightOfHistory(routes: FreightRoute[]): Promise<ReturnType<typeof historyFreight>> {
  const dates = [...new Set(routes.filter((r) => r.truckId).map((r) => r.date))];
  if (!dates.length) return { share: new Map(), total: new Map() };
  const db = createSupabaseAdminClient();
  const [freight, locks] = await Promise.all([
    db.from("quote_delivery_freight").select("delivery_date, truck_id, amount").in("delivery_date", dates),
    db.from("quote_delivery_locks").select("delivery_date, truck_id, stops").in("delivery_date", dates),
  ]);
  const amounts = new Map(
    must<{ delivery_date: string; truck_id: string; amount: number }[]>(freight, "운반비 읽기").map((r) => [`${r.delivery_date}|${r.truck_id}`, r.amount]),
  );
  const lockRows = must<{ delivery_date: string; truck_id: string; stops: LockedTrip["stops"] | null }[]>(locks, "확정 운행 읽기");
  return historyFreight(
    routes,
    (date, truckId) => amounts.get(`${date}|${truckId}`),
    lockRows.map((l) => ({ date: l.delivery_date, truckId: l.truck_id, stops: l.stops ?? [] })),
  );
}
