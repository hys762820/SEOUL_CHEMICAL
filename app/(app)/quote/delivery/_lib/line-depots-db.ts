// 서버에서만 쓴다. secret 키로 품목별 출고 창고 표(quote_delivery_line_depots)를 읽고 쓴다. 규칙은 line-depots.ts
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { LastDepots, LineAuto, LineDepotChange, LineDepots } from "./line-depots";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

/**
 * 전부 읽기 (견적번호 → 품목 키 → 창고 id).
 * auto: 지난번 창고로 자동으로 채운 줄. last: 품목 키 → 가장 최근에 담당자가 직접 고른 창고 (없으면 자동으로 채운 것 중 최근)
 */
export async function readLineDepots(): Promise<{ map: LineDepots; auto: LineAuto; last: LastDepots }> {
  const db = createSupabaseAdminClient();
  const rows = must<{ quote_no: string; line_key: string; depot_id: string; auto: boolean | null; updated_at: string }[]>(
    await db.from("quote_delivery_line_depots").select("quote_no, line_key, depot_id, auto, updated_at").order("updated_at", { ascending: true }).limit(20000),
    "출고 창고 읽기",
  );
  const map: LineDepots = {};
  const auto: LineAuto = {};
  const lastAny: LastDepots = {};
  const lastManual: LastDepots = {};
  for (const r of rows) {
    (map[r.quote_no] ??= {})[r.line_key] = r.depot_id;
    if (r.auto) (auto[r.quote_no] ??= {})[r.line_key] = true;
    else lastManual[r.line_key] = r.depot_id;
    lastAny[r.line_key] = r.depot_id;
  }
  return { map, auto, last: { ...lastAny, ...lastManual } };
}

/** 바뀐 줄 저장 (depotId = null 이면 지움). 견적번호가 없는 줄(row-n)은 저장하지 않는다 */
export async function writeLineDepots(changes: LineDepotChange[], by: string): Promise<void> {
  const ok = changes.filter((c) => c.quoteNo && !c.quoteNo.startsWith("row-") && c.lineKey && c.quoteNo.length <= 100 && c.lineKey.length <= 200).slice(0, 2000);
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const put = ok.filter((c) => c.depotId && c.depotId.length <= 100);
  if (put.length)
    must(
      await db.from("quote_delivery_line_depots").upsert(put.map((c) => ({ quote_no: c.quoteNo, line_key: c.lineKey, depot_id: c.depotId, auto: c.auto === true, updated_at: now, updated_by: by }))),
      "출고 창고 저장",
    );
  for (const c of ok.filter((c) => !c.depotId))
    must(await db.from("quote_delivery_line_depots").delete().eq("quote_no", c.quoteNo).eq("line_key", c.lineKey), "출고 창고 지우기");
}
