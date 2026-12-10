// 엑셀로 확정한 곳의 엑셀 줄 (표 quote_delivery_lock_rows, lock-rows.ts). 서버에서만 부른다 (secret 키).
// 30일 동안 안 바뀐 줄은 저장할 때 지운다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { LockRows } from "./lock-rows";
import type { OrderRow } from "./types";

const TABLE = "quote_delivery_lock_rows";
const KEEP_DAYS = 30;

function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
}

export async function readLockRows(): Promise<LockRows> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("quote_no, rows");
  check(res, "확정 엑셀 줄 읽기");
  return Object.fromEntries(((res.data ?? []) as { quote_no: string; rows: OrderRow[] }[]).map((r) => [r.quote_no, r.rows]));
}

export async function writeLockRows(rows: LockRows, by: string): Promise<void> {
  const db = createSupabaseAdminClient();
  const now = new Date();
  const list = Object.entries(rows).filter(([q, r]) => q && !q.startsWith("row-") && Array.isArray(r) && r.length);
  if (list.length)
    check(await db.from(TABLE).upsert(list.map(([q, r]) => ({ quote_no: q, rows: r, saved_at: now.toISOString(), saved_by: by }))), "확정 엑셀 줄 저장");
  check(await db.from(TABLE).delete().lt("saved_at", new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString()), "오래된 확정 엑셀 줄 지우기");
}
