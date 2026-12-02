import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * 외부 서비스를 부른 횟수를 적고, 하루 한도를 넘기 전에 멈춘다.
 * - 조달청 API는 운영 계정 기준으로 상세기능마다 하루 100,000회까지다. 앱은 그보다 훨씬 낮은 상한을 따로 둔다. 지금 수집, 과거 자료 받기, 전체 순위 받기, 계약 찾기를 모두 합쳐 센다.
 * - 참가자격 요약은 누를 때마다 돈이 들어 하루 횟수를 정해 둔다.
 * 하루는 서울 날짜 기준이다.
 */

export type UsageService = "g2b" | "claude";

/**
 * 앱이 하루에 조달청 API를 부르는 횟수의 상한. 모든 기능을 합쳐 센다. 이 수에 닿으면 어떤 기능도 더 부르지 않는다.
 * 조달청 한도(상세기능마다 하루 100,000회)보다 낮게 둬, 코드가 잘못돼 호출이 몰려도 한도에 닿지 않게 한다.
 */
export const G2B_DAILY_LIMIT = 30_000;

/** 한 번에 읽는 기록 줄 수. 서버의 상한과 같다. */
const USAGE_PAGE = 1000;

/** 하루 요약 횟수. BID_SUMMARY_DAILY_LIMIT 으로 바꿀 수 있다. */
export function summaryDailyLimit(): number {
  const wanted = Number(process.env.BID_SUMMARY_DAILY_LIMIT);
  return Number.isInteger(wanted) && wanted > 0 ? wanted : 50;
}

function seoulDayStart(now: Date): string {
  const day = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return new Date(`${day}T00:00:00+09:00`).toISOString();
}

/** 오늘 쓴 횟수 */
export async function usedToday(service: UsageService, now = new Date()): Promise<number> {
  const db = createSupabaseAdminClient();
  const since = seoulDayStart(now);
  // 서버가 한 번에 1,000줄까지만 준다. 끝까지 끊어 읽지 않으면 기록이 많은 날에 적게 센다.
  let total = 0;
  for (let from = 0; ; from += USAGE_PAGE) {
    const { data, error } = await db
      .from("bid_api_usage")
      .select("calls")
      .eq("service", service)
      .gte("created_at", since)
      .order("id")
      .range(from, from + USAGE_PAGE - 1);
    if (error) throw new Error(`호출 수 조회 실패: ${error.message}`);
    total += (data ?? []).reduce((sum, row) => sum + (row.calls as number), 0);
    if (!data || data.length < USAGE_PAGE) return total;
  }
}

/** 쓴 횟수를 적는다. 0이면 적지 않는다. 적지 못해도 하던 일은 멈추지 않는다. */
export async function recordUsage(service: UsageService, purpose: string, calls: number, createdBy?: string): Promise<void> {
  if (calls <= 0) return;
  const db = createSupabaseAdminClient();
  const { error } = await db.from("bid_api_usage").insert({ service, purpose, calls, created_by: createdBy ?? null });
  if (error) console.error(`[bid] 호출 수 기록 실패(${service}, ${purpose}):`, error.message);
}

/** 조달청 API를 need 회 더 부를 수 있는지 확인한다. 안 되면 담당자가 읽을 문구로 오류를 낸다. */
export async function assertG2bRoom(need: number): Promise<void> {
  const used = await usedToday("g2b");
  if (used + need > G2B_DAILY_LIMIT) {
    throw new Error(`오늘 조달청 API를 ${used.toLocaleString("ko-KR")}회 불러 하루 상한(${G2B_DAILY_LIMIT.toLocaleString("ko-KR")}회)에 가깝습니다. 내일 다시 해 주세요.`);
  }
}

/** 오늘 요약을 한 번 더 만들 수 있는지 확인한다. */
export async function assertSummaryRoom(): Promise<void> {
  const limit = summaryDailyLimit();
  const used = await usedToday("claude");
  if (used >= limit) throw new Error(`오늘 요약을 ${used}번 만들어 하루 상한(${limit}번)에 닿았습니다. 내일 다시 해 주세요.`);
}
