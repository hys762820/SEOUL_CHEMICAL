// 매점매석 고시 감시 마지막 상태 읽기(2026-12-09, 84단계). 서버에서만 쓴다(DB 읽기만). 쓰기는 run-check.ts(실행 기록 regulation-supply).

import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPPLY_RUN_SOURCE, parseSupplyNote, type SupplyState } from "./supply-view";

/** 상태가 들어 있는 가장 최근 실행 기록(실패만 적힌 기록은 건너뜀). 없으면 null(첫날 = 기준 저장) */
export async function loadSupplyState(db: SupabaseClient): Promise<SupplyState | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("note")
    .eq("source", SUPPLY_RUN_SOURCE)
    .like("note", "매점매석 고시 %")
    .order("started_at", { ascending: false })
    .limit(5);
  if (error) return null;
  for (const r of data ?? []) {
    const s = parseSupplyNote(String(r.note ?? ""));
    if (s) return s;
  }
  return null;
}
