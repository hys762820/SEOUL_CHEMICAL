// 서버에서만 쓴다. secret 키로 품목별 출고 창고 표(quote_delivery_line_depots)를 읽고 쓴다. 규칙은 line-depots.ts
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { LineDepotChange, LineDepots } from "./line-depots";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

/** 전부 읽기 (견적번호 → 품목 키 → 창고 id) */
export async function readLineDepots(): Promise<LineDepots> {
  const db = createSupabaseAdminClient();
  const rows = must<{ quote_no: string; line_key: string; depot_id: string }[]>(
    await db.from("quote_delivery_line_depots").select("quote_no, line_key, depot_id").limit(20000),
    "출고 창고 읽기",
  );
  const out: LineDepots = {};
  for (const r of rows) (out[r.quote_no] ??= {})[r.line_key] = r.depot_id;
  return out;
}

/** 바뀐 줄 저장 (depotId = null 이면 지움). 견적번호가 없는 줄(row-n)은 저장하지 않는다 */
export async function writeLineDepots(changes: LineDepotChange[], by: string): Promise<void> {
  const ok = changes.filter((c) => c.quoteNo && !c.quoteNo.startsWith("row-") && c.lineKey && c.quoteNo.length <= 100 && c.lineKey.length <= 200).slice(0, 2000);
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const put = ok.filter((c) => c.depotId && c.depotId.length <= 100);
  if (put.length)
    must(
      await db.from("quote_delivery_line_depots").upsert(put.map((c) => ({ quote_no: c.quoteNo, line_key: c.lineKey, depot_id: c.depotId, updated_at: now, updated_by: by }))),
      "출고 창고 저장",
    );
  for (const c of ok.filter((c) => !c.depotId))
    must(await db.from("quote_delivery_line_depots").delete().eq("quote_no", c.quoteNo).eq("line_key", c.lineKey), "출고 창고 지우기");
}
