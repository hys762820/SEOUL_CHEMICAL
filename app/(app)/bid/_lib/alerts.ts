import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SummaryField } from "../_adapters/claude";
import { alertConditions, type ConditionNotice } from "./conditions";

/**
 * 투찰대기 공고의 정정·취소 알림. 새 공고는 알리지 않는다. 지금은 모의 발송이라 밖으로 보내지 않고 화면에만 보여 준다.
 * 알림은 수집할 때 만든다(_lib/collect.ts).
 */

export type AlertKind = "new" | "changed" | "cancelled";

export const ALERT_LABELS: Record<AlertKind, string> = {
  new: "새 공고",
  changed: "투찰대기 공고 정정",
  cancelled: "투찰대기 공고 취소",
};

export type AlertRow = {
  id: number;
  kind: AlertKind;
  is_mock: boolean;
  created_at: string;
  notice: { id: number; notice_name: string; demand_inst_name: string | null; bid_close_at: string | null } | null;
  /** 알림에 함께 싣는 조건. 조달청 값과 요약에서 값이 있는 것만 */
  conditions: Array<{ label: string; value: string }>;
  /** 공고서 요약이 있는지 */
  summarized: boolean;
};

/** 아직 확인하지 않은 알림. 최근 것부터. 예전에 만든 새 공고 알림은 보여 주지 않는다. */
export async function listUnreadAlerts(limit = 20): Promise<{ rows: AlertRow[]; total: number }> {
  const db = createSupabaseAdminClient();
  const { data, error, count } = await db
    .from("bid_alerts")
    .select(
      "id, kind, is_mock, created_at, notice:bid_notices(id, notice_name, demand_inst_name, bid_close_at, contract_method, award_method, award_floor_rate, delivery_days, delivery_condition, joint_method, regions, licenses, limits_checked_at, item_count, quantity, unit, summary:bid_notice_summaries(fields))",
      { count: "exact" },
    )
    .is("read_at", null)
    .in("kind", ["changed", "cancelled"])
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`알림 조회 실패: ${error.message}`);
  type Joined = Omit<AlertRow, "conditions" | "summarized" | "notice"> & {
    notice: (NonNullable<AlertRow["notice"]> & ConditionNotice & { summary: { fields: SummaryField[] | null } | Array<{ fields: SummaryField[] | null }> | null }) | null;
  };
  const rows = ((data ?? []) as unknown as Joined[]).map((row) => {
    // 공고 하나에 요약은 하나지만, 조인 결과가 배열로 올 수도 있어 둘 다 받는다.
    const summary = Array.isArray(row.notice?.summary) ? (row.notice.summary[0] ?? null) : (row.notice?.summary ?? null);
    const fields = summary?.fields ?? null;
    return { ...row, conditions: row.notice ? alertConditions(row.notice, fields) : [], summarized: !!fields?.length };
  });
  return { rows, total: count ?? 0 };
}
