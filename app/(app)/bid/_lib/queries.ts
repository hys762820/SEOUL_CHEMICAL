import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getG2bMode } from "../_adapters/g2b";
import { BID_SOURCE } from "./collect";
import type { ReviewStatus } from "./format";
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

export type NoticeFilter ={ status?: ReviewStatus; itemId?: number; keyword?: string; includeClosed?: boolean };

export async function listNotices(filter: NoticeFilter, now: Date): Promise<NoticeRow[]> {
  const db = createSupabaseAdminClient();
  let query = db.from("bid_notices").select("*").eq("source", currentSource()).eq("is_latest", true);
  if (filter.status) query = query.eq("review_status", filter.status);
  if (filter.itemId) query = query.eq("matched_item_id", filter.itemId);
  if (filter.keyword) query = query.ilike("notice_name", `%${filter.keyword.replace(/[%_,]/g, " ")}%`);
  if (!filter.includeClosed) query = query.gte("bid_close_at", now.toISOString()).or(NOT_CANCELLED);
  const { data, error } = await query.order("bid_close_at", { ascending: !filter.includeClosed }).limit(300);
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

export async function listResults(): Promise<ResultWithNotice[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_results").select("*").eq("source", currentSource()).order("opened_at", { ascending: false }).limit(200);
  if (error) throw new Error(`개찰 결과 조회 실패: ${error.message}`);
  return attachNotices(db, (data ?? []) as ResultRow[]);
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
