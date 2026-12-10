import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "./format";
import { bidPriceInput, NOTICE_ITEM_COLUMNS, type NoticeItemRow } from "./notice-items";
import { getBidTonPrice, toTons, type PriceInput } from "./price";
import { currentSource } from "./queries";
import { fetchAll, median } from "./trend";

/**
 * 업체 분석. 화면에서 읽는 자료이므로 부르기 전에 requireAllowedUser() 로 권한을 확인한다.
 * - 업체는 사업자등록번호로 묶는다. 이름이 같은 다른 업체가 많다.
 * - 업체별 횟수(bid_company_stats)와 개찰별 1순위·낙찰자(bid_result_gaps)는 DB 함수가 미리 모아 둔다.
 *   개찰 순위표가 100만 줄이 넘어 화면에서 바로 셀 수 없다.
 * - 집계는 바뀐 개찰만 다시 센다(bid_analysis_refresh). 순위를 다시 받았거나 낙찰자가 바뀐 개찰이 대상이다.
 * - 톤당 단가는 모아 두지 않고 화면을 열 때 계산한다(단가 추세와 같은 계산).
 */

type Db = ReturnType<typeof createSupabaseAdminClient>;

/** 금액 차이가 이보다 크거나 1순위 투찰률이 이보다 낮으면 금액을 잘못 적은 것으로 보고 통계에서 뺀다. */
const ODD_GAP_PERCENT = 30;
const ODD_FIRST_RATE = 50;

export type CompanyStat = {
  biz_no: string;
  /** 0 은 품목을 가리지 않은 전체 */
  item_id: number;
  name: string | null;
  bid_count: number;
  valid_count: number;
  win_count: number;
  first_bid_at: string | null;
  last_bid_at: string | null;
  updated_at: string;
};

const STAT_COLUMNS = "biz_no, item_id, name, bid_count, valid_count, win_count, first_bid_at, last_bid_at, updated_at";

/** 아직 집계하지 않았거나 집계한 뒤에 바뀐 개찰 수 */
export async function getPendingCount(): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("bid_analysis_pending", { p_source: currentSource() });
  if (error) throw new Error(`집계 대상 조회 실패: ${error.message}`);
  return Number(data) || 0;
}

/** 마지막으로 집계한 시각 */
export async function getAnalysisTime(): Promise<string | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_company_stats").select("updated_at").eq("source", currentSource()).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`집계 시각 조회 실패: ${error.message}`);
  return (data?.updated_at as string | undefined) ?? null;
}

export type CompanySort = "win" | "valid";

export async function listCompanies(filter: { itemId: number; keyword: string; sort: CompanySort; limit: number }): Promise<CompanyStat[]> {
  const db = createSupabaseAdminClient();
  let query = db.from("bid_company_stats").select(STAT_COLUMNS).eq("source", currentSource()).eq("item_id", filter.itemId);
  const keyword = filter.keyword.replace(/[%_\\]/g, "").trim();
  const digits = keyword.replace(/[-\s]/g, "");
  if (/^\d{3,10}$/.test(digits)) query = query.like("biz_no", `%${digits}%`);
  else if (keyword) query = query.ilike("name", `%${keyword}%`);
  query = filter.sort === "valid" ? query.order("valid_count", { ascending: false }).order("win_count", { ascending: false }) : query.order("win_count", { ascending: false }).order("valid_count", { ascending: false });
  const { data, error } = await query.order("biz_no").limit(filter.limit);
  if (error) throw new Error(`업체 조회 실패: ${error.message}`);
  return (data ?? []) as CompanyStat[];
}

/**
 * 품목을 여러 개 고른 업체 목록. 품목별로 모아 둔 횟수를 업체(사업자번호)마다 더한다.
 * 하나 이하면 listCompanies 와 같다(0개는 전체). 더하기와 정렬은 DB 함수(bid_company_stats_sum)가 한다.
 * 줄을 모두 읽어 와서 더하면 느리다. 이름은 가장 최근에 투찰한 품목의 것이다.
 */
export async function listCompaniesOfItems(filter: { itemIds: number[]; keyword: string; sort: CompanySort; limit: number }): Promise<CompanyStat[]> {
  if (filter.itemIds.length <= 1) return listCompanies({ itemId: filter.itemIds[0] ?? 0, keyword: filter.keyword, sort: filter.sort, limit: filter.limit });
  const db = createSupabaseAdminClient();
  const keyword = filter.keyword.replace(/[%_\\]/g, "").trim();
  const digits = keyword.replace(/[-\s]/g, "");
  const byNumber = /^\d{3,10}$/.test(digits);
  const { data, error } = await db.rpc("bid_company_stats_sum", {
    p_source: currentSource(),
    p_items: filter.itemIds,
    p_keyword: !byNumber && keyword ? keyword : null,
    p_digits: byNumber ? digits : null,
    p_sort: filter.sort,
    p_limit: filter.limit,
  });
  if (error) throw new Error(`업체 조회 실패: ${error.message}`);
  return (data ?? []) as CompanyStat[];
}

/** 한 업체의 전체·품목별 횟수 */
export async function getCompanyStats(bizNo: string): Promise<CompanyStat[]> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_company_stats").select(STAT_COLUMNS).eq("source", currentSource()).eq("biz_no", bizNo).order("item_id");
  if (error) throw new Error(`업체 조회 실패: ${error.message}`);
  return (data ?? []) as CompanyStat[];
}

type NoticeLite = {
  id: number;
  notice_no: string;
  notice_ord: string;
  is_latest: boolean;
  notice_name: string;
  demand_inst_name: string | null;
  budget_amount: number | null;
  estimated_price: number | null;
  vat_amount: number | null;
  item_count: number;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  matched_item_id: number | null;
  contract_method: string | null;
};
const NOTICE_COLUMNS = "id, notice_no, notice_ord, is_latest, notice_name, demand_inst_name, contract_method, budget_amount, estimated_price, vat_amount, item_count, quantity, unit, unit_price, matched_item_id";

export type BidContext = { notice: NoticeLite; input: PriceInput; itemId: number | null };

/** 공고번호 묶음을 나눠 조회한다. 주소가 너무 길어지지 않게 150개씩 묻는다. */
async function inChunks<T>(values: string[], ask: (chunk: string[], from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const all: T[] = [];
  for (let i = 0; i < values.length; i += 150) {
    const chunk = values.slice(i, i + 150);
    all.push(...(await fetchAll<T>((from, to) => ask(chunk, from, to), what)));
  }
  return all;
}

/**
 * 투찰·낙찰 금액을 톤당 단가로 바꾸는 데 필요한 공고 값.
 * noticeNos 가 null 이면 모든 공고를 읽는다.
 */
async function loadContext(db: Db, source: string, noticeNos: string[] | null): Promise<(noticeNo: string, noticeOrd: string, bidClassNo: string) => BidContext | null> {
  const [notices, items, summaries] = await Promise.all([
    noticeNos
      ? inChunks<NoticeLite>(noticeNos, (chunk, from, to) => db.from("bid_notices").select(NOTICE_COLUMNS).eq("source", source).in("notice_no", chunk).order("id").range(from, to), "공고")
      : fetchAll<NoticeLite>((from, to) => db.from("bid_notices").select(NOTICE_COLUMNS).eq("source", source).order("id").range(from, to), "공고"),
    noticeNos
      ? inChunks<NoticeItemRow>(noticeNos, (chunk, from, to) => db.from("bid_notice_items").select(NOTICE_ITEM_COLUMNS).eq("source", source).in("notice_no", chunk).order("id").range(from, to), "품목별 수량")
      : fetchAll<NoticeItemRow>((from, to) => db.from("bid_notice_items").select(NOTICE_ITEM_COLUMNS).eq("source", source).order("id").range(from, to), "품목별 수량"),
    fetchAll<{ notice_id: number; tons: number | null }>((from, to) => db.from("bid_notice_summaries").select("notice_id, tons").not("tons_confirmed_at", "is", null).order("notice_id").range(from, to), "요약"),
  ]);

  const byKey = new Map<string, NoticeLite>();
  const latest = new Map<string, NoticeLite>();
  for (const notice of notices) {
    byKey.set(`${notice.notice_no}|${notice.notice_ord}`, notice);
    if (notice.is_latest || !latest.has(notice.notice_no)) latest.set(notice.notice_no, notice);
  }
  const itemsByKey = new Map<string, NoticeItemRow[]>();
  for (const item of items) {
    const key = `${item.notice_no}|${item.notice_ord}`;
    itemsByKey.set(key, [...(itemsByKey.get(key) ?? []), item]);
  }
  const tons = new Map(summaries.map((row) => [row.notice_id, row.tons]));

  return (noticeNo, noticeOrd, bidClassNo) => {
    const notice = byKey.get(`${noticeNo}|${noticeOrd}`) ?? latest.get(noticeNo);
    if (!notice) return null;
    const base: PriceInput = {
      budgetAmount: notice.budget_amount,
      estimatedPrice: notice.estimated_price,
      vatAmount: notice.vat_amount,
      quantity: notice.quantity,
      unit: notice.unit,
      unitPrice: notice.unit_price,
      itemCount: notice.item_count,
      confirmedTons: tons.get(notice.id) ?? null,
    };
    const { input, lot } = bidPriceInput(base, itemsByKey.get(`${notice.notice_no}|${notice.notice_ord}`) ?? [], bidClassNo);
    return { notice, input, itemId: lot ? lot.matched_item_id : notice.matched_item_id };
  };
}

const tonOf = (amount: number | null, input: PriceInput): number | null => {
  const price = getBidTonPrice(amount, input).withoutVat;
  return price ? Math.round(price) : null;
};

/** 서울 날짜 기준 연도 */
export function seoulYear(iso: string): string {
  return formatDate(iso).slice(0, 4);
}

export type CompanyBid = {
  resultId: number;
  noticeName: string;
  instName: string | null;
  itemId: number | null;
  /** 공고의 계약방법(수의계약, 제한경쟁 등). 공고를 못 찾으면 null */
  contractMethod: string | null;
  openedAt: string | null;
  bidderCount: number | null;
  /** 개찰 순위. 낙찰하한선 미달 등 무효 투찰은 null */
  rank: number | null;
  bidAmount: number | null;
  bidRate: number | null;
  remark: string | null;
  won: boolean;
  /** 이 업체가 쓴 톤당 단가(부가세 제외). 톤수를 알 수 없는 공고는 null */
  tonPrice: number | null;
  /** 같은 개찰의 낙찰 단가 */
  winnerTonPrice: number | null;
  /** 공고의 톤수. 담당자가 확인한 값이 있으면 그것, 없으면 수량 칸에서 계산. 알 수 없으면 null */
  tons: number | null;
};

type RankWithResult = {
  rank: number | null;
  bid_amount: number | null;
  bid_rate: number | null;
  remark: string | null;
  bid_results: { id: number; notice_no: string; notice_ord: string; bid_class_no: string; winner_biz_no: string | null; winner_amount: number | null; bidder_count: number | null; opened_at: string | null };
};

/** 한 업체의 모든 투찰. 최근 것부터. */
export async function loadCompanyBids(bizNo: string): Promise<CompanyBid[]> {
  const db = createSupabaseAdminClient();
  const source = currentSource();
  const rows = await fetchAll<RankWithResult>(
    (from, to) =>
      db
        .from("bid_result_ranks")
        .select("rank, bid_amount, bid_rate, remark, bid_results!inner(id, source, notice_no, notice_ord, bid_class_no, winner_biz_no, winner_amount, bidder_count, opened_at)")
        .eq("bidder_biz_no", bizNo)
        .eq("bid_results.source", source)
        .order("id")
        .range(from, to),
    "업체 투찰",
  );
  if (rows.length === 0) return [];
  const contextOf = await loadContext(db, source, [...new Set(rows.map((row) => row.bid_results.notice_no))]);

  const bids: CompanyBid[] = [];
  for (const row of rows) {
    const result = row.bid_results;
    const context = contextOf(result.notice_no, result.notice_ord, result.bid_class_no);
    bids.push({
      resultId: result.id,
      noticeName: context?.notice.notice_name ?? result.notice_no,
      instName: context?.notice.demand_inst_name ?? null,
      itemId: context?.itemId ?? null,
      contractMethod: context?.notice.contract_method ?? null,
      openedAt: result.opened_at,
      bidderCount: result.bidder_count,
      rank: row.rank,
      bidAmount: row.bid_amount,
      bidRate: row.bid_rate,
      remark: row.remark,
      won: !!result.winner_biz_no && result.winner_biz_no === bizNo,
      tonPrice: context ? tonOf(row.bid_amount, context.input) : null,
      winnerTonPrice: context ? tonOf(result.winner_amount, context.input) : null,
      tons: context ? (context.input.confirmedTons ?? toTons(context.input.quantity, context.input.unit)) : null,
    });
  }
  return bids.sort((a, b) => ((a.openedAt ?? "") < (b.openedAt ?? "") ? 1 : -1));
}

export type YearRow = { year: string; valid: number; wins: number; priced: number; median: number | null; winnerMedian: number | null; gapPercent: number | null; rate: number | null };

/** 연도별 요약. 순위에 든 투찰만 센다. gapPercent 는 같은 개찰의 낙찰 단가보다 몇 % 높게 썼는지의 중앙값. */
export function yearlySummary(bids: CompanyBid[]): YearRow[] {
  const byYear = new Map<string, CompanyBid[]>();
  for (const bid of bids) {
    if (bid.rank === null || !bid.openedAt) continue;
    const year = seoulYear(bid.openedAt);
    byYear.set(year, [...(byYear.get(year) ?? []), bid]);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([year, list]) => {
      const priced = list.filter((bid) => bid.tonPrice !== null);
      const both = priced.filter((bid) => bid.winnerTonPrice);
      const gap = medianOf(both.map((bid) => ((bid.tonPrice as number) / (bid.winnerTonPrice as number) - 1) * 100));
      const rates = list.map((bid) => bid.bidRate).filter((rate): rate is number => rate !== null);
      return {
        year,
        valid: list.length,
        wins: list.filter((bid) => bid.won).length,
        priced: priced.length,
        median: median(priced.map((bid) => bid.tonPrice as number)),
        winnerMedian: median(both.map((bid) => bid.winnerTonPrice as number)),
        gapPercent: gap,
        rate: medianOf(rates),
      };
    });
}

/** 소수도 그대로 두는 중앙값 */
export function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export type GapRow = {
  result_id: number;
  ranked_count: number;
  first_count: number;
  first_biz_no: string | null;
  first_name: string | null;
  first_amount: number | null;
  first_rate: number | null;
  winner_rank: number | null;
  winner_bid_amount: number | null;
  winner_bid_rate: number | null;
};
const GAP_COLUMNS = "result_id, ranked_count, first_count, first_biz_no, first_name, first_amount, first_rate, winner_rank, winner_bid_amount, winner_bid_rate";

/** 개찰 1건의 1순위·낙찰자 집계. 아직 집계하지 않았으면 null */
export async function getGap(resultId: number): Promise<GapRow | null> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("bid_result_gaps").select(GAP_COLUMNS).eq("result_id", resultId).maybeSingle();
  if (error) throw new Error(`1순위 집계 조회 실패: ${error.message}`);
  return (data as GapRow | null) ?? null;
}

/** 1순위 금액 대비 낙찰자 투찰금액의 차이(%) */
export function gapPercent(gap: Pick<GapRow, "first_amount" | "winner_bid_amount">): number | null {
  if (!gap.first_amount || gap.winner_bid_amount === null) return null;
  return (gap.winner_bid_amount / gap.first_amount - 1) * 100;
}

/** 금액을 잘못 적은 것으로 보이는 개찰인지(1순위 투찰률이 지나치게 낮거나 차이가 지나치게 큼) */
export function isOddGap(gap: Pick<GapRow, "first_amount" | "first_rate" | "winner_bid_amount">): boolean {
  const percent = gapPercent(gap);
  return (gap.first_rate !== null && gap.first_rate < ODD_FIRST_RATE) || (percent !== null && Math.abs(percent) > ODD_GAP_PERCENT);
}

export type GapCase = {
  resultId: number;
  noticeName: string;
  instName: string | null;
  itemId: number | null;
  openedAt: string;
  bidderCount: number | null;
  rankedCount: number;
  firstName: string | null;
  firstBizNo: string | null;
  firstCount: number;
  firstRate: number | null;
  winnerName: string | null;
  winnerBizNo: string | null;
  /** 낙찰자의 개찰 순위. 순위표에는 있지만 순위가 비어 있으면 null */
  winnerRank: number | null;
  winnerRate: number | null;
  /** 낙찰자가 1순위였는지 */
  isFirst: boolean;
  /** 1순위 금액 대비 낙찰자 투찰금액의 차이(%) */
  amountGapPercent: number | null;
  /** 톤당 단가 차이(낙찰자 − 1순위, 부가세 제외) */
  tonGap: number | null;
  /** 금액을 잘못 적은 것으로 보여 통계에서 뺀 개찰 */
  odd: boolean;
};

type ResultForGap = { id: number; notice_no: string; notice_ord: string; bid_class_no: string; winner_name: string | null; winner_biz_no: string | null; bidder_count: number | null; opened_at: string | null };

/** 낙찰자가 정해졌고 순위표에서 낙찰자를 찾은 모든 개찰. 최근 것부터. */
export async function loadGapCases(): Promise<GapCase[]> {
  const db = createSupabaseAdminClient();
  const source = currentSource();
  const [results, gaps, contextOf] = await Promise.all([
    fetchAll<ResultForGap>(
      (from, to) => db.from("bid_results").select("id, notice_no, notice_ord, bid_class_no, winner_name, winner_biz_no, bidder_count, opened_at").eq("source", source).not("winner_biz_no", "is", null).order("id").range(from, to),
      "개찰 결과",
    ),
    fetchAll<GapRow>((from, to) => db.from("bid_result_gaps").select(GAP_COLUMNS).not("winner_bid_amount", "is", null).order("result_id").range(from, to), "1순위 집계"),
    loadContext(db, source, null),
  ]);
  const gapById = new Map(gaps.map((gap) => [gap.result_id, gap]));

  const cases: GapCase[] = [];
  for (const result of results) {
    const gap = gapById.get(result.id);
    if (!gap || !result.opened_at || gap.first_count === 0) continue;
    const context = contextOf(result.notice_no, result.notice_ord, result.bid_class_no);
    const odd = isOddGap(gap);
    const firstTon = context && !odd ? tonOf(gap.first_amount, context.input) : null;
    const winnerTon = context && !odd ? tonOf(gap.winner_bid_amount, context.input) : null;
    cases.push({
      resultId: result.id,
      noticeName: context?.notice.notice_name ?? result.notice_no,
      instName: context?.notice.demand_inst_name ?? null,
      itemId: context?.itemId ?? null,
      openedAt: result.opened_at,
      bidderCount: result.bidder_count,
      rankedCount: gap.ranked_count,
      firstName: gap.first_name,
      firstBizNo: gap.first_biz_no,
      firstCount: gap.first_count,
      firstRate: gap.first_rate,
      winnerName: result.winner_name,
      winnerBizNo: result.winner_biz_no,
      winnerRank: gap.winner_rank,
      winnerRate: gap.winner_bid_rate,
      isFirst: gap.winner_rank === 1,
      amountGapPercent: gapPercent(gap),
      tonGap: firstTon !== null && winnerTon !== null ? winnerTon - firstTon : null,
      odd,
    });
  }
  return cases.sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1));
}
