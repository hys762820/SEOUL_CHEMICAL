// 전략물자 별표 마지막 결과 읽기(2026-12-09, 82단계). 서버에서만 쓴다(DB 읽기만, pdf·파일 없음). 쓰기는 run-check.ts(실행 기록).

import type { SupabaseClient } from "@supabase/supabase-js";
import { STRATEGIC_RUN_SOURCE, parseStateNote, type StrategicState } from "./strategic-view";

/**
 * 마지막으로 읽은 별표 결과: 실행 기록 regulation-strategic 중 결과(note "별표 결과 {…}")가 들어 있는 가장 최근 기록.
 * 기록은 별표를 읽은 날(판이 바뀐 날·처음)과 실패한 날에만 남는다. 결과 없이 실패만 적힌 기록("전략물자 별표 확인 실패")은 건너뛰고
 * 그 전 결과를 쓴다. 결과가 하나도 없으면 null(품목 상세는 11/26 수동 값, 매일 확인은 지금 판을 다시 읽어 기준을 남김).
 */
export async function loadStrategicState(db: SupabaseClient): Promise<StrategicState | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("note")
    .eq("source", STRATEGIC_RUN_SOURCE)
    .like("note", "별표 결과 %")
    .order("started_at", { ascending: false })
    .limit(5);
  if (error) return null;
  for (const r of data ?? []) {
    const s = parseStateNote(String(r.note ?? ""));
    if (s) return s;
  }
  return null;
}
