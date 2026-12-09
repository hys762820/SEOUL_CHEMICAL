// 서버에서만 쓴다 (actions.ts). 접수및견적 담당이 열어 둔 조회 함수 quote_delivery_orders 를 secret 키로 부른다. 읽기만 한다.
// 자세한 항목·조건은 app/(app)/quote/quote.md 의 '발주일·발주서·배차 연동'.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { rowsFromOrders, type OrderLine } from "./history";
import type { OrderRow } from "./types";

/** 한 번에 불러오는 최대 접수 수 */
const LIMIT = 2000;

/** 발주 확정된 접수 그대로 (배차 현황 엑셀) */
export async function readOrderLines(): Promise<OrderLine[]> {
  const db = createSupabaseAdminClient();
  const res = await db.rpc("quote_delivery_orders", { payload: { ordered: true, limit: LIMIT } });
  if (res.error) throw new Error(`이력관리 읽기 실패: ${res.error.message}`);
  return (Array.isArray(res.data) ? res.data : []) as OrderLine[];
}

/** 발주 확정된 건만 */
export async function readHistoryRows(): Promise<{ rows: OrderRow[]; receipts: number }> {
  const orders = await readOrderLines();
  return { rows: rowsFromOrders(orders), receipts: orders.length };
}
