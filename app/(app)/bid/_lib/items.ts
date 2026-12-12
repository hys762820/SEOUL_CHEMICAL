import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getG2bClient, type G2bCatalogItem } from "../_adapters/g2b";
import { currentSource } from "./queries";
import { assertG2bRoom, recordUsage } from "./usage";

/** 품목 자료. 환경설정 › 나라장터 입찰이 public.ts 를 거쳐 쓴다(2026-12-12, 입찰 탭의 품목 관리 화면은 없앰). 부르기 전에 requireAllowedUser() 로 권한을 확인한다. */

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

/** 품목을 추가하거나 켜고 끈 결과. message 는 화면에 그대로 보여 줄 한 문장이다. */
export type ItemChange = { ok: boolean; message: string };

/**
 * 품목을 추가한다. 세부품명번호(숫자 10자리)로 등록하고, 이름은 조달청 물품 목록의 세부품명을 쓴다(API 1회).
 * name 은 찾기 목록에서 고를 때만 함께 온다. 조달청에 번호를 묻지 못했을 때 이 이름으로 등록한다.
 * 꺼 둔 품목과 번호가 같으면 새로 만들지 않고 다시 켠다. 환경설정이 public.ts 의 addBidItem 으로 부른다.
 */
export async function addItem(rawNo: string, rawName: string, by: string): Promise<ItemChange> {
  const name = rawName.trim();
  const no = rawNo.replace(/[\s-]/g, "");
  if (!/^\d{10}$/.test(no)) return { ok: false, message: "세부품명번호는 숫자 10자리입니다." };

  const db = createSupabaseAdminClient();
  const { data: same, error: sameError } = await db.from("bid_items").select("id, name, detail_item_no, is_active").eq("detail_item_no", no).order("id").limit(1);
  if (sameError) return { ok: false, message: `품목을 확인하지 못했습니다: ${sameError.message}` };
  const existing = (same ?? [])[0];
  if (existing) {
    if (existing.is_active) return { ok: false, message: `이미 등록된 품목입니다: ${existing.name} (${existing.detail_item_no})` };
    const { error } = await db.from("bid_items").update({ is_active: true, updated_by: by, updated_at: new Date().toISOString() }).eq("id", existing.id);
    if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
    return { ok: true, message: `꺼 두었던 품목 '${existing.name}'을 다시 켰습니다.` };
  }

  const checked = await checkItemNo(no, by);
  if (checked.status === "missing") return { ok: false, message: `조달청 물품 목록에 없는 번호입니다: ${no}. 번호를 다시 확인해 주세요.` };
  if (checked.status === "unknown" && !name) return { ok: false, message: `조달청에서 번호를 확인하지 못해 추가하지 않았습니다. 잠시 뒤 다시 해 주세요. (${checked.reason})` };
  const official = checked.status === "found" ? checked.item.name : name.slice(0, 50);

  // 이름이 같고 번호가 다른 품목이 조달청 목록에 있다(예: 소금). 표에서 이름이 겹치지 않게 번호를 붙인다.
  const { data: sameName, error: nameError } = await db.from("bid_items").select("id").eq("name", official).limit(1);
  if (nameError) return { ok: false, message: `품목을 확인하지 못했습니다: ${nameError.message}` };
  const saveName = sameName?.length ? `${official} ${no}` : official;

  const { error } = await db.from("bid_items").insert({ name: saveName, detail_item_no: no, is_active: true, updated_by: by, updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  const notes = [
    checked.status === "found" && !checked.item.inUse ? "조달청이 지금은 쓰지 않는 번호라 새 공고가 없을 수 있습니다." : "",
    checked.status === "unknown" ? "조달청에서 번호를 확인하지는 못했습니다." : "",
  ].filter(Boolean);
  return { ok: true, message: [`'${saveName}'(${no})을 추가했습니다. 다음 수집부터 이 품목의 공고를 받습니다.`, ...notes].join(" ") };
}

/** 품목을 켜거나 끈다. 지우지 않는다(과거 공고와의 연결을 지키기 위해). 환경설정은 public.ts 의 setBidItemActive 로 세부품명번호를 넘긴다. */
export async function setItemActive(target: { id: number } | { no: string }, active: boolean, by: string): Promise<ItemChange> {
  const db = createSupabaseAdminClient();
  const query = db.from("bid_items").update({ is_active: active, updated_by: by, updated_at: new Date().toISOString() });
  const { data, error } = await ("id" in target ? query.eq("id", target.id) : query.eq("detail_item_no", target.no)).select("id");
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  if (!data?.length) return { ok: false, message: "품목을 찾을 수 없습니다." };
  return { ok: true, message: active ? "다시 켰습니다." : "껐습니다." };
}
