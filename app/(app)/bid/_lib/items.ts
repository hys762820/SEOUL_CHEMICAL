import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { currentSource } from "./queries";

/** 품목 관리 화면에서 읽는 자료. 부르기 전에 requireAllowedUser() 로 권한을 확인한다. */

export type ItemRow = {
  id: number;
  name: string;
  detail_item_no: string | null;
  is_active: boolean;
  created_at: string;
  updated_by: string | null;
  updated_at: string | null;
};

export async function listAllItems(): Promise<ItemRow[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_items").select("id, name, detail_item_no, is_active, created_at, updated_by, updated_at").order("id");
  if (error) throw new Error(`품목 조회 실패: ${error.message}`);
  return (data ?? []) as ItemRow[];
}

export type ItemCandidate = { no: string; name: string; noticeCount: number };

/**
 * 지금까지 받은 공고의 구매 품목에서 이름에 keyword 가 들어간 것을 찾는다.
 * 한 번도 수집되지 않은 품목은 나오지 않는다.
 */
export async function searchItemCandidates(keyword: string): Promise<ItemCandidate[]> {
  const word = keyword.trim();
  if (word.length < 2) return [];
  const db = createSupabaseAdminClient();
  const counts = new Map<string, ItemCandidate>();
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await db
      .from("bid_notices")
      .select("items")
      .eq("source", currentSource())
      .neq("items", "[]")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`품목 후보 조회 실패: ${error.message}`);
    for (const row of data ?? []) {
      for (const item of (row.items ?? []) as Array<{ no?: string; name?: string }>) {
        if (!item.no || !item.name || !item.name.includes(word)) continue;
        const current = counts.get(item.no);
        if (current) current.noticeCount++;
        else counts.set(item.no, { no: item.no, name: item.name, noticeCount: 1 });
      }
    }
    if (!data || data.length < 1000) break;
  }
  return [...counts.values()].sort((a, b) => b.noticeCount - a.noticeCount).slice(0, 30);
}
