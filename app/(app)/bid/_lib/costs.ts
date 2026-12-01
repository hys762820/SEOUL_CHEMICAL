import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * 원가와 검토 단가. 담당자가 공고마다 넣는 회사 내부 자료다.
 * 공고 번호로 묶어 저장하므로 정정 공고가 나와도 이어진다.
 */

export type CostRow = {
  source: string;
  notice_no: string;
  item_id: number | null;
  cost_per_ton: number | null;
  review_price: number | null;
  memo: string | null;
  updated_by: string | null;
  updated_at: string;
};

const COLUMNS = "source, notice_no, item_id, cost_per_ton, review_price, memo, updated_by, updated_at";

export async function getCost(source: string, noticeNo: string): Promise<CostRow | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_notice_costs").select(COLUMNS).eq("source", source).eq("notice_no", noticeNo).maybeSingle();
  if (error) throw new Error(`원가 조회 실패: ${error.message}`);
  return (data as CostRow | null) ?? null;
}

/** 같은 품목에서 마지막으로 넣은 원가. 입력 칸의 기본값으로 쓴다. */
export async function getLastCostOfItem(source: string, itemId: number | null, exceptNoticeNo: string): Promise<number | null> {
  if (!itemId) return null;
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("bid_notice_costs")
    .select("cost_per_ton")
    .eq("source", source)
    .eq("item_id", itemId)
    .neq("notice_no", exceptNoticeNo)
    .not("cost_per_ton", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`원가 조회 실패: ${error.message}`);
  return (data?.[0]?.cost_per_ton as number | undefined) ?? null;
}
