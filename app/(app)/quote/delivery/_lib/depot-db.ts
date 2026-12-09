// 출발지(창고) 목록 (표 quote_delivery_depots). 서버에서만 부른다 (secret 키).

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Depot } from "./depots";

const TABLE = "quote_delivery_depots";

function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
}

export async function readDepots(): Promise<Depot[]> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("id, name, address, is_default, sort, open_min, close_min, lunch_from, lunch_to, load_min").order("sort").order("name");
  check(res, "창고 읽기");
  type Row = { id: string; name: string; address: string; is_default: boolean; open_min: number | null; close_min: number | null; lunch_from: number | null; lunch_to: number | null; load_min: number | null };
  return ((res.data ?? []) as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    address: r.address,
    isDefault: r.is_default,
    hours: r.open_min != null && r.close_min != null ? { from: r.open_min, to: r.close_min } : null,
    lunch: r.lunch_from != null && r.lunch_to != null ? { from: r.lunch_from, to: r.lunch_to } : null,
    loadMin: r.load_min,
  }));
}

/** 저장 (기본으로 하면 다른 창고의 기본은 푼다). 새 창고는 맨 뒤 */
export async function writeDepot(d: Depot, by: string): Promise<void> {
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();
  if (d.isDefault) check(await db.from(TABLE).update({ is_default: false }).neq("id", d.id), "기본 창고 풀기");
  const exists = await db.from(TABLE).select("id").eq("id", d.id);
  check(exists, "창고 찾기");
  const row = {
    name: d.name.trim(),
    address: d.address.trim(),
    is_default: d.isDefault,
    open_min: d.hours?.from ?? null,
    close_min: d.hours?.to ?? null,
    lunch_from: d.lunch?.from ?? null,
    lunch_to: d.lunch?.to ?? null,
    load_min: d.loadMin ?? null,
    updated_at: now,
    updated_by: by,
  };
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
