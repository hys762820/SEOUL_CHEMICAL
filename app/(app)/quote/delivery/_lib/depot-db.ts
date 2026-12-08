// 출발지(창고) 목록 (표 quote_delivery_depots). 서버에서만 부른다 (secret 키).

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Depot } from "./depots";

const TABLE = "quote_delivery_depots";

function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
}

export async function readDepots(): Promise<Depot[]> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("id, name, address, is_default, sort").order("sort").order("name");
  check(res, "창고 읽기");
  return ((res.data ?? []) as { id: string; name: string; address: string; is_default: boolean }[]).map((r) => ({ id: r.id, name: r.name, address: r.address, isDefault: r.is_default }));
}

/** 저장 (기본으로 하면 다른 창고의 기본은 푼다). 새 창고는 맨 뒤 */
export async function writeDepot(d: Depot, by: string): Promise<void> {
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();
  if (d.isDefault) check(await db.from(TABLE).update({ is_default: false }).neq("id", d.id), "기본 창고 풀기");
  const exists = await db.from(TABLE).select("id").eq("id", d.id);
  check(exists, "창고 찾기");
  const row = { name: d.name.trim(), address: d.address.trim(), is_default: d.isDefault, updated_at: now, updated_by: by };
  if ((exists.data ?? []).length) {
    check(await db.from(TABLE).update(row).eq("id", d.id), "창고 저장");
    return;
  }
  const last = await db.from(TABLE).select("sort").order("sort", { ascending: false }).limit(1);
  check(last, "창고 순서 읽기");
  const sort = (((last.data ?? []) as { sort: number }[])[0]?.sort ?? -1) + 1;
  check(await db.from(TABLE).insert({ id: d.id, ...row, sort }), "창고 추가");
}

export async function removeDepotRow(id: string): Promise<void> {
  const db = createSupabaseAdminClient();
  check(await db.from(TABLE).delete().eq("id", id), "창고 지우기");
}
