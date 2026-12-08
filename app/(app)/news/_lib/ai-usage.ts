// 이 파일은 이번 달 AI 기사 판단 사용량 모으기 역할을 한다. (서버 전용, "품목·키워드" 화면이 쓴다)
// 수집 기록(collection_runs)의 note 에 남긴 "AI 판단 n건(관련 적음 m건)", "AI 비용 약 n원"을 더한다.
// 개발자가 없는 회사가 DB 를 열지 않고도 AI 비용과 판단 결과를 화면에서 보게 하기 위해서다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parseAiNote } from "./text";

export type AiMonthUsage = { judged: number; irrelevant: number; costKrw: number; runs: number };
export { parseAiNote };

/** 이번 달(서울 시간) AI 기사 판단 합계. 기록을 못 읽으면 예외를 던진다 */
export async function monthAiUsage(now: Date = new Date()): Promise<AiMonthUsage> {
  // 서울 시간 이번 달 1일 0시
  const seoul = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const start = new Date(Date.UTC(seoul.getUTCFullYear(), seoul.getUTCMonth(), 1) - 9 * 60 * 60 * 1000).toISOString();
  const { data, error } = await createSupabaseAdminClient()
    .from("collection_runs")
    .select("note")
    .like("source", "news-%")
    .like("note", "%AI %")
    .gte("started_at", start)
    .limit(5000);
  if (error) throw new Error(`수집 기록 읽기 실패: ${error.message}`);
  const total: AiMonthUsage = { judged: 0, irrelevant: 0, costKrw: 0, runs: 0 };
  for (const row of data ?? []) {
    const u = parseAiNote(row.note as string | null);
    total.judged += u.judged;
    total.irrelevant += u.irrelevant;
    total.costKrw += u.costKrw;
    if (u.judged || u.costKrw) total.runs++;
  }
  return total;
}
