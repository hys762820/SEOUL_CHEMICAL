import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getG2bClient, type G2bCatalogItem } from "../_adapters/g2b";
import { currentSource } from "./queries";
import { assertG2bRoom, recordUsage } from "./usage";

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
 * 한 번도 수집되지 않은 품목은 나오지 않는다. 환경설정 화면도 이 함수를 쓴다.
 */
export async function searchItemCandidates(keyword: string): Promise<ItemCandidate[]> {
  const word = keyword.trim();
  if (word.length < 2) return [];
  return [...(await countNoticeItems((item) => item.name.includes(word))).values()].sort((a, b) => b.noticeCount - a.noticeCount).slice(0, 30);
}

/** 받은 공고의 구매 품목 중 wanted 에 맞는 것을 번호별로 센다. */
async function countNoticeItems(wanted: (item: { no: string; name: string }) => boolean): Promise<Map<string, ItemCandidate>> {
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
        if (!item.no || !item.name || !wanted({ no: item.no, name: item.name })) continue;
        const current = counts.get(item.no);
        if (current) current.noticeCount++;
        else counts.set(item.no, { no: item.no, name: item.name, noticeCount: 1 });
      }
    }
    if (!data || data.length < 1000) break;
  }
  return counts;
}

/** 한 번에 보여 주는 후보 수 */
export const CATALOG_SEARCH_LIMIT = 30;

export type CatalogCandidate = { no: string; name: string; description: string | null; inUse: boolean; noticeCount: number };

export type CatalogSearch = {
  candidates: CatalogCandidate[];
  /** 찾은 전체 수. candidates 는 CATALOG_SEARCH_LIMIT 건까지다. */
  total: number;
  /** catalog: 조달청 물품 목록에서 찾음. notices: 조달청에 묻지 못해 받은 공고에서 찾음 */
  from: "catalog" | "notices";
  /** 조달청에 묻지 못한 이유. from 이 notices 일 때만 있다 */
  problem: string | null;
};

/**
 * 조달청 물품 목록에서 세부품명에 keyword 가 들어간 것을 찾는다(API 1회).
 * 받은 공고가 많은 것부터 준다. 조달청에 묻지 못하면 받은 공고에서 찾은 것을 준다.
 */
export async function searchCatalogCandidates(keyword: string, askedBy?: string): Promise<CatalogSearch> {
  const word = keyword.trim();
  if (word.length < 2) return { candidates: [], total: 0, from: "catalog", problem: null };

  const client = getG2bClient();
  let found: { items: G2bCatalogItem[]; total: number };
  try {
    if (client.mode === "real") await assertG2bRoom(1);
    found = await client.searchCatalogItems(word, CATALOG_SEARCH_LIMIT);
  } catch (error) {
    const candidates = (await searchItemCandidates(word)).map((item) => ({ ...item, description: null, inUse: true }));
    return { candidates, total: candidates.length, from: "notices", problem: error instanceof Error ? error.message : "알 수 없는 오류" };
  } finally {
    await recordUsage("g2b", "품목 찾기", client.callCount(), askedBy);
  }

  const nos = new Set(found.items.map((item) => item.no));
  const counts = nos.size > 0 ? await countNoticeItems((item) => nos.has(item.no)) : new Map<string, ItemCandidate>();
  const candidates = found.items.map((item) => ({ ...item, noticeCount: counts.get(item.no)?.noticeCount ?? 0 }));
  // 정렬은 순서를 지키므로 공고 수가 같으면 조달청이 준 순서(번호순)다.
  candidates.sort((a, b) => b.noticeCount - a.noticeCount);
  return { candidates, total: found.total, from: "catalog", problem: null };
}

export type ItemNoCheck =
  | { status: "found"; item: G2bCatalogItem }
  /** 조달청 물품 목록에 없는 번호 */
  | { status: "missing" }
  /** 조달청에 묻지 못했다 */
  | { status: "unknown"; reason: string };

/** 세부품명번호가 조달청 물품 목록에 있는지 확인한다(API 1회). */
export async function checkItemNo(no: string, askedBy?: string): Promise<ItemNoCheck> {
  const client = getG2bClient();
  try {
    if (client.mode === "real") await assertG2bRoom(1);
    const item = await client.findCatalogItem(no);
    if (item) return { status: "found", item };
    // 샘플 목록에는 몇 개만 있어서, 없다고 해서 없는 번호라고 할 수 없다.
    if (client.mode === "sample") return { status: "unknown", reason: "조달청 인증키(DATA_GO_KR_SERVICE_KEY)가 없어 샘플 목록에서만 확인했습니다" };
    return { status: "missing" };
  } catch (error) {
    return { status: "unknown", reason: error instanceof Error ? error.message : "알 수 없는 오류" };
  } finally {
    await recordUsage("g2b", "품목 번호 확인", client.callCount(), askedBy);
  }
}
