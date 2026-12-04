import type { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * 업체 분석 표(bid_company_stats, bid_result_gaps)를 다시 집계한다. 조달청 API는 부르지 않는다.
 * 수집(collect.ts)에서도 부르므로 화면용 조회(queries.ts, company.ts)를 불러오지 않는다.
 * 권한 확인은 부르는 쪽(서버 액션, 수집)에서 먼저 한다.
 */

type Db = ReturnType<typeof createSupabaseAdminClient>;

/** 한 번에 집계하는 개찰의 참여 업체 수 합계. 참여 업체가 수천 곳인 개찰도 한 번에 몇 초 안에 끝나게 잡았다. */
const REFRESH_ROWS = 3000;
/** 전체를 다시 만들 때 개찰별 줄을 한 번에 만드는 양 */
const REBUILD_ROWS = 200_000;

/**
 * 바뀐 개찰과 거기에 참여한 업체만 다시 집계한다. 남은 개찰 수를 돌려준다.
 * 정해 준 시간(budgetMs) 안에서 되풀이하고, 다 못 하면 남긴다. 다음에 부르면 이어서 한다.
 */
export async function refreshAnalysis(db: Db, source: string, budgetMs = 40_000): Promise<{ remaining: number }> {
  const startedAt = Date.now();
  for (;;) {
    const { data, error } = await db.rpc("bid_analysis_refresh", { p_source: source, p_rows: REFRESH_ROWS, p_with_stats: true });
    if (error) throw new Error(`업체 집계 실패: ${error.message}`);
    const remaining = Number(data) || 0;
    if (remaining === 0 || Date.now() - startedAt > budgetMs) return { remaining };
  }
}

/** 전체 다시 집계의 단계 수: 비우기 1 + 개찰별 줄 1 + 사업자번호 첫 자리 10 */
export const REBUILD_STEPS = 12;

/**
 * 전체를 다시 만드는 일을 한 단계 한다. 한 단계가 몇 초에서 십몇 초라 화면이 단계마다 다시 부른다.
 * 0: 개찰별 줄 비우기, 1: 개찰별 줄 만들기(남으면 같은 단계를 다시), 2~11: 사업자번호 첫 자리별로 업체 횟수 세기.
 * 다음에 할 단계를 돌려주고, 끝나면 null 이다.
 */
export async function rebuildAnalysisStep(db: Db, source: string, step: number): Promise<number | null> {
  if (step === 0) {
    const { error } = await db.rpc("bid_analysis_reset", { p_source: source });
    if (error) throw new Error(`집계 비우기 실패: ${error.message}`);
    return 1;
  }
  if (step === 1) {
    const { data, error } = await db.rpc("bid_analysis_refresh", { p_source: source, p_rows: REBUILD_ROWS, p_with_stats: false });
    if (error) throw new Error(`개찰별 집계 실패: ${error.message}`);
    return (Number(data) || 0) > 0 ? 1 : 2;
  }
  if (step >= 2 && step < REBUILD_STEPS) {
    const { error } = await db.rpc("bid_analysis_rebuild_companies", { p_source: source, p_prefix: String(step - 2) });
    if (error) throw new Error(`업체 집계 실패: ${error.message}`);
    return step + 1 < REBUILD_STEPS ? step + 1 : null;
  }
  return null;
}
