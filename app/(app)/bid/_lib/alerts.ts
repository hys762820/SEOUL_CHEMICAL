import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * 새 공고 알림. 지금은 모의 발송이라 밖으로 보내지 않고 화면에만 보여 준다.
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
};

/** 아직 확인하지 않은 알림. 최근 것부터. */
export async function listUnreadAlerts(limit = 20): Promise<{ rows: AlertRow[]; total: number }> {
  const db = createSupabaseAdminClient();
  const { data, error, count } = await db
    .from("bid_alerts")
    .select("id, kind, is_mock, created_at, notice:bid_notices(id, notice_name, demand_inst_name, bid_close_at)", { count: "exact" })
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`알림 조회 실패: ${error.message}`);
  return { rows: (data ?? []) as unknown as AlertRow[], total: count ?? 0 };
}
