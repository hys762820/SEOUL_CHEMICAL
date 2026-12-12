import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getG2bMode } from "../_adapters/g2b";
import { BID_SOURCE } from "./collect";
import type { ReviewStatus } from "./format";
import { WITHDRAWN_REMARK } from "./lowest-bid";
import { NOTICE_ITEM_COLUMNS, type NoticeItemRow } from "./notice-items";
import type { PriceInput } from "./price";

/** 화면에서 읽는 자료. 부르기 전에 requireAllowedUser() 로 권한을 확인한다. */

export type BidItem = { id: number; name: string; detail_item_no: string | null };

export type NoticeRow = {
  id: number;
  source: string;
  notice_no: string;
  notice_ord: string;
  is_latest: boolean;
  notice_name: string;
  notice_kind: string | null;
  change_reason: string | null;
  notice_inst_name: string | null;
  demand_inst_name: string | null;
  bid_method: string | null;
  contract_method: string | null;
  award_method: string | null;
  notice_at: string | null;
  bid_begin_at: string | null;
  bid_close_at: string | null;
  open_at: string | null;
  budget_amount: number | null;
  estimated_price: number | null;
  vat_amount: number | null;
  item_no: string | null;
  item_name: string | null;
  item_count: number;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  detail_url: string | null;
  files: Array<{ name: string; url: string | null }>;
  matched_item_id: number | null;
  /** 낙찰하한율(%) */
  award_floor_rate: number | null;
  /** 입찰참가자격 등록 마감 일시 */
  qualify_deadline: string | null;
  delivery_days: number | null;
  delivery_condition: string | null;
  joint_method: string | null;
  /** 참가 가능 지역. null 은 아직 받지 않음, 빈 배열은 조달청에 등록된 제한이 없음(공고서에는 있을 수 있다) */
  regions: string[] | null;
  licenses: Array<{ group: string; name: string; alternatives: string[] }> | null;
  limits_checked_at: string | null;
  /** 개찰 전에 공개된 기초금액. 입찰 분류마다 한 줄 */
  basis: Array<{ bidClassNo: string; amount: number; openedAt: string | null; rangeLow: number | null; rangeHigh: number | null }> | null;
  basis_checked_at: string | null;
  summary_tried_at: string | null;
  review_status: ReviewStatus;
  review_memo: string | null;
  reviewed_at: string | null;
  collected_at: string;
  updated_at: string;
};

export type ResultRow = {
  id: number;
  source: string;
  notice_no: string;
  notice_ord: string;
  bid_class_no: string;
  rebid_no: string;
  basis_amount: number | null;
  planned_price: number | null;
  winner_name: string | null;
  /** 최종 낙찰자 사업자등록번호. 같은 업체인지는 이름이 아니라 이 값으로 본다 */
  winner_biz_no: string | null;
  winner_amount: number | null;
  winner_rate: number | null;
  bidder_count: number | null;
  opened_at: string | null;
  final_award_date: string | null;
  /** 전체 순위를 받은 시각. 과거 자료로 들어온 낙찰은 null 이다. */
  ranks_collected_at: string | null;
};

export type ContractRow = {
  contract_no: string;
  unty_contract_no: string | null;
  notice_no: string | null;
  contract_name: string;
  contract_date: string | null;
  amount: number | null;
  contract_method: string | null;
  suppliers: Array<{ name: string; share: number | null }>;
  detail_url: string | null;
};

export type RankRow = {
  seq: number;
  rank: number | null;
  bidder_name: string | null;
  bidder_biz_no: string | null;
  bid_amount: number | null;
  bid_rate: number | null;
  remark: string | null;
};

/** 인증키가 있으면 실제 자료(g2b)만, 없으면 샘플 자료(sample)만 보여 준다. */
export function currentSource(): "g2b" | "sample" {
  return getG2bMode() === "real" ? "g2b" : "sample";
}

export function toPriceInput(notice: NoticeRow): PriceInput {
  return {
    budgetAmount: notice.budget_amount,
    estimatedPrice: notice.estimated_price,
    vatAmount: notice.vat_amount,
    quantity: notice.quantity,
    unit: notice.unit,
    unitPrice: notice.unit_price,
    itemCount: notice.item_count,
  };
}

export async function listItems(): Promise<BidItem[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_items").select("id, name, detail_item_no").eq("is_active", true).order("id");
  if (error) throw new Error(`품목 조회 실패: ${error.message}`);
  return data ?? [];
}

/** 취소 공고가 아닌 것. 공고 종류가 비어 있는 공고도 남긴다. */
const NOT_CANCELLED = "notice_kind.is.null,notice_kind.neq.취소공고";

/** 목록 정렬. close: 마감이 가까운 순(마감된 것도 볼 때는 늦은 순), posted: 최근에 게시된 순 */
export type NoticeSort = "close" | "posted";

export type NoticeFilter = { status?: ReviewStatus; itemId?: number; keyword?: string; includeClosed?: boolean; sort?: NoticeSort };

export async function listNotices(filter: NoticeFilter, now: Date): Promise<NoticeRow[]> {
  const db = createSupabaseAdminClient();
  let query = db.from("bid_notices").select("*").eq("source", currentSource()).eq("is_latest", true);
  if (filter.status) query = query.eq("review_status", filter.status);
  if (filter.itemId) query = query.eq("matched_item_id", filter.itemId);
  if (filter.keyword) query = query.ilike("notice_name", `%${filter.keyword.replace(/[%_,]/g, " ")}%`);
  if (!filter.includeClosed) query = query.gte("bid_close_at", now.toISOString()).or(NOT_CANCELLED);
  // 게시 시각이 비어 있는 공고는 맨 아래로 보낸다.
  const ordered = filter.sort === "posted" ? query.order("notice_at", { ascending: false, nullsFirst: false }) : query.order("bid_close_at", { ascending: !filter.includeClosed });
  const { data, error } = await ordered.limit(300);
  if (error) throw new Error(`공고 조회 실패: ${error.message}`);
  return (data ?? []) as NoticeRow[];
}

/** 검토 상태별 건수(마감 전이고 취소되지 않은 공고) */
export async function countByStatus(now: Date): Promise<Record<string, number>> {
  const db = createSupabaseAdminClient();
  const counts: Record<string, number> = {};
  // 서버가 한 번에 1,000줄까지만 주므로 끊어 읽는다.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("bid_notices")
      .select("review_status")
      .eq("source", currentSource())
      .eq("is_latest", true)
      .gte("bid_close_at", now.toISOString())
      .or(NOT_CANCELLED)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`공고 건수 조회 실패: ${error.message}`);
    for (const row of data ?? []) counts[row.review_status] = (counts[row.review_status] ?? 0) + 1;
    if (!data || data.length < 1000) return counts;
  }
}

export async function getNotice(id: number): Promise<NoticeRow | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_notices").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`공고 조회 실패: ${error.message}`);
  return (data as NoticeRow | null) ?? null;
}

/** 같은 공고번호의 다른 차수(정정 이력) */
export async function listNoticeVersions(notice: NoticeRow): Promise<Array<Pick<NoticeRow, "id" | "notice_ord" | "notice_kind" | "notice_at" | "change_reason">>> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("bid_notices")
    .select("id, notice_ord, notice_kind, notice_at, change_reason")
    .eq("source", notice.source)
    .eq("notice_no", notice.notice_no)
    .order("notice_ord", { ascending: false });
  if (error) throw new Error(`공고 차수 조회 실패: ${error.message}`);
  return data ?? [];
}

/** 공고의 개찰 결과 전부. 품목을 나눠 입찰한 공고는 입찰 분류마다 한 줄이다. 가장 최근 차수의 것만 준다. */
export async function listResultsForNotice(notice: NoticeRow): Promise<ResultRow[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_results").select("*").eq("source", notice.source).eq("notice_no", notice.notice_no).order("notice_ord", { ascending: false }).order("bid_class_no").order("rebid_no", { ascending: false });
  if (error) throw new Error(`개찰 결과 조회 실패: ${error.message}`);
  const rows = (data ?? []) as ResultRow[];
  const latestOrd = rows[0]?.notice_ord;
  // 재입찰이 있으면 분류마다 마지막 것만 남긴다.
  const byClass = new Map<string, ResultRow>();
  for (const row of rows) if (row.notice_ord === latestOrd && !byClass.has(row.bid_class_no)) byClass.set(row.bid_class_no, row);
  return [...byClass.values()];
}

/** items 는 그 공고(같은 차수)의 구매 대상 품목. 받지 않았으면 빈 배열 */
export type ResultWithNotice = { result: ResultRow; notice: NoticeRow | null; items: NoticeItemRow[] };

/** 공고 한 차수의 구매 대상 품목 */
export async function listNoticeItems(notice: Pick<NoticeRow, "source" | "notice_no" | "notice_ord">): Promise<NoticeItemRow[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_notice_items").select(NOTICE_ITEM_COLUMNS).eq("source", notice.source).eq("notice_no", notice.notice_no).eq("notice_ord", notice.notice_ord).order("seq");
  if (error) throw new Error(`품목별 수량 조회 실패: ${error.message}`);
  return (data ?? []) as NoticeItemRow[];
}

async function attachNotices(db: ReturnType<typeof createSupabaseAdminClient>, results: ResultRow[]): Promise<ResultWithNotice[]> {
  if (results.length === 0) return [];
  const { data, error } = await db
    .from("bid_notices")
    .select("*")
    .eq("source", results[0].source)
    .in("notice_no", [...new Set(results.map((r) => r.notice_no))]);
  if (error) throw new Error(`공고 조회 실패: ${error.message}`);
  const notices = (data ?? []) as NoticeRow[];
  const multi = [...new Set(notices.filter((n) => n.item_count > 1).map((n) => n.notice_no))];
  let allItems: NoticeItemRow[] = [];
  if (multi.length > 0) {
    const { data: itemRows, error: itemsError } = await db.from("bid_notice_items").select(NOTICE_ITEM_COLUMNS).eq("source", results[0].source).in("notice_no", multi).order("seq");
    if (itemsError) throw new Error(`품목별 수량 조회 실패: ${itemsError.message}`);
    allItems = (itemRows ?? []) as NoticeItemRow[];
  }
  return results.map((result) => {
    const notice = notices.find((n) => n.notice_no === result.notice_no && n.notice_ord === result.notice_ord) ?? notices.find((n) => n.notice_no === result.notice_no) ?? null;
    const items = notice ? allItems.filter((item) => item.notice_no === notice.notice_no && item.notice_ord === notice.notice_ord) : [];
    return { result, notice, items };
  });
}

/** 개찰 결과 목록에 한 번에 보여 주는 건수 */
/** 개찰 결과 목록 한 쪽의 줄 수. 입찰 탭 목록은 모두 30줄씩 나눈다(_components/pager.tsx 의 PAGE_SIZE 와 같다) */
export const RESULT_LIST_LIMIT = 30;
/** 찾는 말에 맞는 공고를 이 수까지만 본다(주소 길이 때문에 더 넣지 않는다). */
const RESULT_KEYWORD_NOTICES = 300;

/**
 * resultIds 를 주면 그 개찰만 본다(우리 회사가 참여한 개찰만 보기).
 * awardedOnly 는 낙찰자가 정해진 개찰만 본다(유찰과 낙찰자 미정을 뺀다).
 * offset, limit 은 쪽을 넘길 때 쓴다. 안 주면 처음부터 RESULT_LIST_LIMIT 건이다.
 */
export type ResultFilter = { itemId?: number; keyword?: string; resultIds?: number[]; awardedOnly?: boolean; offset?: number; limit?: number };

/**
 * 개찰 결과. 최근 개찰부터 RESULT_LIST_LIMIT 건(offset, limit 을 주면 그만큼).
 * - 품목은 집계해 둔 값(bid_result_gaps.item_id)으로 거른다. 나눠 입찰한 공고는 입찰 분류의 품목이다.
 *   아직 집계하지 않은 개찰은 품목을 골랐을 때 나오지 않는다.
 * - 찾는 말은 공고명과 수요기관에서 찾는다.
 */
export async function listResults(filter: ResultFilter = {}): Promise<{ rows: ResultWithNotice[]; keywordCut: boolean }> {
  const db = createSupabaseAdminClient();
  const source = currentSource();

  if (filter.resultIds?.length === 0) return { rows: [], keywordCut: false };
  let noticeNos: string[] | null = null;
  let keywordCut = false;
  if (filter.keyword) {
    const like = `%${filter.keyword.replace(/[%_,]/g, " ")}%`;
    const find = (column: "notice_name" | "demand_inst_name") =>
      db.from("bid_notices").select("notice_no").eq("source", source).ilike(column, like).order("notice_at", { ascending: false }).limit(RESULT_KEYWORD_NOTICES);
    const [byName, byInst] = await Promise.all([find("notice_name"), find("demand_inst_name")]);
    if (byName.error || byInst.error) throw new Error(`공고 찾기 실패: ${(byName.error ?? byInst.error)?.message}`);
    const found = [...new Set([...(byName.data ?? []), ...(byInst.data ?? [])].map((row) => row.notice_no as string))];
    keywordCut = found.length > RESULT_KEYWORD_NOTICES || (byName.data?.length ?? 0) >= RESULT_KEYWORD_NOTICES || (byInst.data?.length ?? 0) >= RESULT_KEYWORD_NOTICES;
    noticeNos = found.slice(0, RESULT_KEYWORD_NOTICES);
    if (noticeNos.length === 0) return { rows: [], keywordCut: false };
  }

  let query = filter.itemId
    ? db.from("bid_results").select("*, gap:bid_result_gaps!inner(item_id)").eq("gap.item_id", filter.itemId)
    : db.from("bid_results").select("*");
  query = query.eq("source", source);
  if (noticeNos) query = query.in("notice_no", noticeNos);
  if (filter.resultIds) query = query.in("id", filter.resultIds);
  if (filter.awardedOnly) query = query.not("winner_name", "is", null);
  const offset = filter.offset ?? 0;
  const { data, error } = await query
    .order("opened_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + (filter.limit ?? RESULT_LIST_LIMIT) - 1);
  if (error) throw new Error(`개찰 결과 조회 실패: ${error.message}`);
  // 품목으로 거를 때는 줄마다 gap 이 딸려 오지만 쓰지 않는다.
  return { rows: await attachNotices(db, (data ?? []) as unknown as ResultRow[]), keywordCut };
}

/** 우리 회사가 참여한 개찰에서 고르는 건수. 이보다 많으면 최근 개찰만 본다(주소 길이 때문). */
const OWN_RESULTS_LIMIT = 400;

/**
 * 한 업체가 낸 투찰을 개찰 번호(result_id)별로 준다. 개찰 결과 목록에서 우리 회사 순위를 보여 줄 때 쓴다.
 * 한 개찰에 같은 업체가 두 번 나오면 순위가 앞선 것을 쓴다.
 */
export async function listBidsOfCompany(bizNo: string): Promise<Map<number, RankRow>> {
  const db = createSupabaseAdminClient();
  const byResult = new Map<number, RankRow>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("bid_result_ranks")
      .select("result_id, seq, rank, bidder_name, bidder_biz_no, bid_amount, bid_rate, remark")
      .eq("bidder_biz_no", bizNo)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`업체 투찰 조회 실패: ${error.message}`);
    for (const row of (data ?? []) as Array<RankRow & { result_id: number }>) {
      const before = byResult.get(row.result_id);
      if (!before || (row.rank ?? Infinity) < (before.rank ?? Infinity)) byResult.set(row.result_id, row);
    }
    if (!data || data.length < 1000) break;
  }
  return byResult;
}

/** 개찰 번호를 최근 것(번호가 큰 것)부터 OWN_RESULTS_LIMIT 개까지 고른다. */
export function recentResultIds(ids: Iterable<number>): number[] {
  return [...ids].sort((a, b) => b - a).slice(0, OWN_RESULTS_LIMIT);
}

/** 개찰 건수. 전체(total), 낙찰자가 정해진 것(awarded), 품목별(집계해 둔 값 기준). */
export async function countResultsByItem(itemIds: number[]): Promise<{ total: number; awarded: number; byItem: Map<number, number> }> {
  const db = createSupabaseAdminClient();
  const source = currentSource();
  const [all, awarded, ...each] = await Promise.all([
    db.from("bid_results").select("id", { count: "exact", head: true }).eq("source", source),
    db.from("bid_results").select("id", { count: "exact", head: true }).eq("source", source).not("winner_name", "is", null),
    ...itemIds.map((id) => db.from("bid_results").select("id, gap:bid_result_gaps!inner(item_id)", { count: "exact", head: true }).eq("source", source).eq("gap.item_id", id)),
  ]);
  const failed = [all, awarded, ...each].find((res) => res.error);
  if (failed?.error) throw new Error(`개찰 건수 조회 실패: ${failed.error.message}`);
  return { total: all.count ?? 0, awarded: awarded.count ?? 0, byItem: new Map(itemIds.map((id, index) => [id, each[index].count ?? 0])) };
}

export async function getResult(id: number): Promise<(ResultWithNotice & { ranks: RankRow[] }) | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_results").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`개찰 결과 조회 실패: ${error.message}`);
  if (!data) return null;
  const [withNotice] = await attachNotices(db, [data as ResultRow]);
  const { data: ranks, error: ranksError } = await db
    .from("bid_result_ranks")
    .select("seq, rank, bidder_name, bidder_biz_no, bid_amount, bid_rate, remark")
    .eq("result_id", id)
    .order("seq")
    .limit(1000);
  if (ranksError) throw new Error(`개찰 순위 조회 실패: ${ranksError.message}`);
  return { ...withNotice, ranks: (ranks ?? []) as RankRow[] };
}

const RANK_COLUMNS = "seq, rank, bidder_name, bidder_biz_no, bid_amount, bid_rate, remark";

/**
 * 한 개찰에서 한 업체가 낸 투찰. 개찰 결과 상세에서 우리 투찰을 찾을 때 쓴다.
 * 같은 업체가 두 번 나오면 순위가 앞선 것을 쓴다(목록의 listBidsOfCompany 와 같다).
 */
export async function getBidOfCompany(resultId: number, bizNo: string): Promise<RankRow | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_result_ranks").select(RANK_COLUMNS).eq("result_id", resultId).eq("bidder_biz_no", bizNo).order("seq");
  if (error) throw new Error(`업체 투찰 조회 실패: ${error.message}`);
  let best: RankRow | null = null;
  for (const row of (data ?? []) as RankRow[]) {
    if (!best || (row.rank ?? Infinity) < (best.rank ?? Infinity)) best = row;
  }
  return best;
}

/** 한 개찰에서 그 순위의 투찰. 없으면 null */
export async function getBidAtRank(resultId: number, rank: number): Promise<RankRow | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_result_ranks").select(RANK_COLUMNS).eq("result_id", resultId).eq("rank", rank).order("seq").limit(1);
  if (error) throw new Error(`순위 투찰 조회 실패: ${error.message}`);
  return ((data ?? []) as RankRow[])[0] ?? null;
}

/**
 * 한 개찰에서 금액이 낮은 투찰 몇 줄. 순위표가 1,000줄을 넘어 화면에 다 읽지 못한 개찰에서 가장 낮게 쓴 업체를 찾을 때 쓴다.
 * 스스로 물린 투찰은 뺀다. 고르는 일은 pickLowestBid 가 한다.
 */
export async function listLowestBids(resultId: number): Promise<RankRow[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("bid_result_ranks")
    .select(RANK_COLUMNS)
    .eq("result_id", resultId)
    .gt("bid_amount", 0)
    .or(`remark.is.null,remark.neq.${WITHDRAWN_REMARK}`)
    .order("bid_amount")
    .order("seq")
    .limit(20);
  if (error) throw new Error(`가장 낮은 투찰 조회 실패: ${error.message}`);
  return (data ?? []) as RankRow[];
}

/** 공고번호에 연결된 계약(변경 계약 포함) */
export async function listContractsForNotice(source: string, noticeNo: string): Promise<ContractRow[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("bid_contracts")
    .select("contract_no, unty_contract_no, notice_no, contract_name, contract_date, amount, contract_method, suppliers, detail_url")
    .eq("source", source)
    .eq("notice_no", noticeNo)
    .order("contract_no");
  if (error) throw new Error(`계약 조회 실패: ${error.message}`);
  return (data ?? []) as ContractRow[];
}

export type LastRun = { started_at: string; success: boolean; error: string | null; note: string | null };

/** 마지막 수집 기록과 마지막으로 성공한 시각 */
export async function getLastRuns(): Promise<{ last: LastRun | null; lastSuccessAt: string | null }> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("collection_runs")
    .select("started_at, success, error, note")
    .eq("source", BID_SOURCE)
    .order("started_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(`수집 기록 조회 실패: ${error.message}`);
  const runs = (data ?? []) as LastRun[];
  return { last: runs[0] ?? null, lastSuccessAt: runs.find((run) => run.success)?.started_at ?? null };
}
