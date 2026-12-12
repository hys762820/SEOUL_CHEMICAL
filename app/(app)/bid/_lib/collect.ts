import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createCollectDb } from "./collect-db";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { getG2bClient, type G2bClient, type G2bNotice, type G2bOpening } from "../_adapters/g2b";
import { assertG2bRoom, recordUsage } from "./usage";
import { formatDate } from "./format";
import { assertSampleCollectAllowed } from "./sample-guard";
import { autoSummarize } from "./auto-summary";
import { refreshAnalysis } from "./analysis";

/** collection_runs 표에 남기는 출처 이름 */
export const BID_SOURCE = "g2b-bids";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const KST_OFFSET = 9 * 60 * MINUTE;
/** 나라장터 API가 한 번에 받는 날짜 수. 시간이 아니라 서울 날짜로 센다(시작일과 끝일 포함 7일). */
const WINDOW_DAYS = 7;

/** 그 시각이 속한 서울 날짜의 0시 */
function startOfSeoulDay(date: Date): Date {
  const shifted = date.getTime() + KST_OFFSET;
  return new Date(shifted - (shifted % DAY) - KST_OFFSET);
}

/**
 * 조회할 기간. 시작일을 주면 그날 0시부터 7일째 날 끝까지(지금을 넘지 않게),
 * 주지 않으면 오늘을 포함해 최근 7일(서울 날짜)이다.
 */
export function getWindow(now: Date, fromOption?: Date): { from: Date; to: Date } {
  if (fromOption) {
    const from = startOfSeoulDay(fromOption);
    const end = new Date(from.getTime() + WINDOW_DAYS * DAY - MINUTE);
    return { from, to: end.getTime() < now.getTime() ? end : now };
  }
  return { from: new Date(startOfSeoulDay(now).getTime() - (WINDOW_DAYS - 1) * DAY), to: now };
}
/** 한 번 실행할 때 개찰 결과를 받아 올 공고 수. 공고 1건에 API를 3번 부른다. */
const MAX_OPENINGS_PER_RUN = 10;
/** 개찰 일시가 이만큼 지났는데도 결과가 없으면 '결과 없음'으로 적고 다시 묻지 않는다. */
const GIVE_UP_AFTER_MS = 7 * DAY;
/** 한 번 실행할 때 품목별 수량을 받는 공고 수(공고마다 API 1회) */
const MAX_ITEM_FETCHES_PER_RUN = 30;
/** 한 번 실행할 때 낙찰자를 다시 확인하는 공고 수(공고마다 API 1회) */
const MAX_WINNER_CHECKS_PER_RUN = 30;
/** 한 번 실행할 때 참가 제한(지역·면허)을 받는 공고 수(공고마다 API 2회) */
const MAX_LIMIT_FETCHES_PER_RUN = 15;
/** 한 번 실행할 때 기초금액을 확인하는 공고 수(공고마다 API 1회) */
const MAX_BASIS_CHECKS_PER_RUN = 15;
/** 한 번 실행할 때 자동으로 요약하는 공고 수 */
const MAX_AUTO_SUMMARIES_PER_RUN = 10;
/** 수집 끝에 업체 분석을 다시 집계하는 데 쓰는 시간. 넘으면 남기고 업체 분석 화면에서 이어서 한다. */
const ANALYSIS_BUDGET_MS = 20_000;
/** 개찰 뒤 이 기간이 지나도 낙찰자가 없으면 더 묻지 않는다 */
const WINNER_CHECK_WINDOW_MS = 180 * DAY;

export type CollectSummary = {
  ok: boolean;
  mode: "sample" | "real";
  /** 받아 온 공고 수(차수별) */
  notices: number;
  /** 그중 처음 본 공고 수 */
  newNotices: number;
  /** 새로 저장한 개찰 결과 수 */
  openings: number;
  message: string;
};

type Db = ReturnType<typeof createSupabaseAdminClient>;

function toNoticeRow(notice: G2bNotice, source: string, matchedItemId: number | null) {
  return {
    source,
    notice_no: notice.noticeNo,
    notice_ord: notice.noticeOrd,
    notice_name: notice.name,
    notice_kind: notice.kind,
    change_reason: notice.changeReason,
    notice_inst_name: notice.noticeInstName,
    demand_inst_name: notice.demandInstName,
    bid_method: notice.bidMethod,
    contract_method: notice.contractMethod,
    award_method: notice.awardMethod,
    notice_at: notice.noticeAt,
    bid_begin_at: notice.bidBeginAt,
    bid_close_at: notice.bidCloseAt,
    open_at: notice.openAt,
    budget_amount: notice.budgetAmount,
    estimated_price: notice.estimatedPrice,
    vat_amount: notice.vatAmount,
    item_no: notice.itemNo,
    item_name: notice.itemName,
    item_count: notice.itemCount,
    items: notice.items,
    quantity: notice.quantity,
    unit: notice.unit,
    unit_price: notice.unitPrice,
    detail_url: notice.detailUrl,
    files: notice.files,
    matched_item_id: matchedItemId,
    award_floor_rate: notice.awardFloorRate,
    qualify_deadline: notice.qualifyDeadline,
    delivery_days: notice.deliveryDays,
    delivery_condition: notice.deliveryCondition,
    joint_method: notice.jointMethod,
    updated_at: new Date().toISOString(),
  };
}

/**
 * 알림을 만든다. 새 공고는 알리지 않는다(목록을 가려서 뺐다).
 * - 처음 보는 공고번호의 공고: 알리지 않는다
 * - 이미 '투찰대기'로 둔 공고의 정정·취소: 'changed' / 'cancelled'
 */
async function createAlerts(
  db: Db,
  source: string,
  fresh: Array<{ notice_no: string; notice_ord: string; notice_kind: string | null }>,
  before: Array<{ notice_no: string; review_status: string }>,
): Promise<void> {
  const seenNos = new Set(before.map((row) => row.notice_no));
  const waitingNos = new Set(before.filter((row) => row.review_status === "waiting").map((row) => row.notice_no));

  const wanted = new Map<string, "new" | "changed" | "cancelled">();
  for (const row of fresh) {
    const key = `${row.notice_no}|${row.notice_ord}`;
    if (seenNos.has(row.notice_no) && waitingNos.has(row.notice_no)) {
      wanted.set(key, row.notice_kind === "취소공고" ? "cancelled" : "changed");
    }
  }
  if (wanted.size === 0) return;

  const { data, error } = await db
    .from("bid_notices")
    .select("id, notice_no, notice_ord, is_latest")
    .eq("source", source)
    .in("notice_no", [...new Set(fresh.map((row) => row.notice_no))]);
  if (error) throw new Error(`알림 대상 조회 실패: ${error.message}`);

  const alerts: Array<{ notice_id: number; kind: "new" | "changed" | "cancelled"; is_mock: boolean }> = [];
  for (const row of data ?? []) {
    const kind = wanted.get(`${row.notice_no}|${row.notice_ord}`);
    // 한 번에 여러 차수가 들어오면 가장 높은 차수에만 알린다.
    if (kind && row.is_latest) alerts.push({ notice_id: row.id as number, kind, is_mock: true });
  }
  if (alerts.length === 0) return;
  const { error: insertError } = await db.from("bid_alerts").upsert(alerts, { onConflict: "notice_id,kind", ignoreDuplicates: true });
  if (insertError) throw new Error(`알림 저장 실패: ${insertError.message}`);
}

/**
 * 공고를 저장한다. 검토 상태는 건드리지 않는다. 처음 본 공고 수를 돌려준다.
 * alerts 가 true 이면 투찰대기 공고의 정정·취소 알림도 만든다(과거 자료를 받을 때는 만들지 않는다).
 */
export async function saveNotices(db: Db, source: string, found: Array<{ notice: G2bNotice; itemId: number | null }>, alerts = false): Promise<number> {
  if (found.length === 0) return 0;
  const noticeNos = [...new Set(found.map((f) => f.notice.noticeNo))];

  const { data: before, error: beforeError } = await db
    .from("bid_notices")
    .select("notice_no, notice_ord, review_status, review_memo, reviewed_at")
    .eq("source", source)
    .in("notice_no", noticeNos);
  if (beforeError) throw new Error(`공고 조회 실패: ${beforeError.message}`);
  const known = new Set((before ?? []).map((row) => `${row.notice_no}|${row.notice_ord}`));

  const rows = found.map((f) => toNoticeRow(f.notice, source, f.itemId));
  const { error: upsertError } = await db.from("bid_notices").upsert(rows, { onConflict: "source,notice_no,notice_ord" });
  if (upsertError) throw new Error(`공고 저장 실패: ${upsertError.message}`);

  // 같은 공고번호의 여러 차수 중 가장 높은 차수만 목록에 보이게 한다.
  const { data: after, error: afterError } = await db
    .from("bid_notices")
    .select("id, notice_no, notice_ord")
    .eq("source", source)
    .in("notice_no", noticeNos);
  if (afterError) throw new Error(`공고 차수 확인 실패: ${afterError.message}`);

  const byNo = new Map<string, Array<{ id: number; notice_ord: string }>>();
  for (const row of after ?? []) byNo.set(row.notice_no, [...(byNo.get(row.notice_no) ?? []), row]);

  for (const [noticeNo, list] of byNo) {
    if (list.length < 2) continue;
    const latest = list.reduce((a, b) => (b.notice_ord > a.notice_ord ? b : a));
    await db.from("bid_notices").update({ is_latest: false }).eq("source", source).eq("notice_no", noticeNo).neq("id", latest.id);
    await db.from("bid_notices").update({ is_latest: true }).eq("id", latest.id);

    // 정정 공고(새 차수)가 처음 들어왔으면 이전 차수의 검토 상태와 메모를 이어받는다.
    if (!known.has(`${noticeNo}|${latest.notice_ord}`)) {
      const previous = (before ?? [])
        .filter((row) => row.notice_no === noticeNo && row.review_status !== "unreviewed")
        .sort((a, b) => (a.notice_ord < b.notice_ord ? 1 : -1))[0];
      if (previous) {
        await db
          .from("bid_notices")
          .update({ review_status: previous.review_status, review_memo: previous.review_memo, reviewed_at: previous.reviewed_at })
          .eq("id", latest.id);
      }
    }
  }

  const fresh = rows.filter((row) => !known.has(`${row.notice_no}|${row.notice_ord}`));
  if (alerts && fresh.length > 0) await createAlerts(db, source, fresh, before ?? []);
  return fresh.length;
}

export async function saveOpening(db: Db, source: string, opening: G2bOpening): Promise<void> {
  const { data, error } = await db
    .from("bid_results")
    .upsert(
      {
        source,
        notice_no: opening.noticeNo,
        notice_ord: opening.noticeOrd,
        bid_class_no: opening.bidClassNo,
        rebid_no: opening.rebidNo,
        basis_amount: opening.basisAmount,
        planned_price: opening.plannedPrice,
        winner_name: opening.winnerName,
        winner_biz_no: opening.winnerBizNo ?? null,
        winner_amount: opening.winnerAmount,
        winner_rate: opening.winnerRate,
        bidder_count: opening.bidderCount,
        opened_at: opening.openedAt,
        final_award_date: opening.finalAwardDate,
        collected_at: new Date().toISOString(),
        ranks_collected_at: new Date().toISOString(),
      },
      { onConflict: "source,notice_no,notice_ord,bid_class_no,rebid_no" },
    )
    .select("id")
    .single();
  if (error || !data) throw new Error(`개찰 결과 저장 실패: ${error?.message ?? "행 없음"}`);

  // 순위는 지우고 다시 넣는다.
  const { error: deleteError } = await db.from("bid_result_ranks").delete().eq("result_id", data.id);
  if (deleteError) throw new Error(`개찰 순위 정리 실패: ${deleteError.message}`);

  const ranks = opening.ranks.map((rank, index) => ({
    result_id: data.id,
    seq: index + 1,
    rank: rank.rank,
    bidder_name: rank.bidderName,
    bidder_biz_no: rank.bidderBizNo ?? null,
    bid_amount: rank.bidAmount,
    bid_rate: rank.bidRate,
    remark: rank.remark,
  }));
  for (let i = 0; i < ranks.length; i += 500) {
    const { error: insertError } = await db.from("bid_result_ranks").insert(ranks.slice(i, i + 500));
    if (insertError) throw new Error(`개찰 순위 저장 실패: ${insertError.message}`);
  }
}

/** 개찰 일시가 지났는데 결과가 아직 없는 공고의 개찰 결과를 받아 온다. */
async function collectOpenings(client: G2bClient, db: Db, source: string, now: Date, preferNoticeNos: string[]): Promise<number> {
  const { data: opened, error } = await db
    .from("bid_notices")
    .select("notice_no, notice_ord, open_at")
    .eq("source", source)
    .eq("is_latest", true)
    .neq("notice_kind", "취소공고")
    .lt("open_at", now.toISOString())
    .order("open_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`개찰 대상 조회 실패: ${error.message}`);
  if (!opened?.length) return 0;

  const { data: done, error: doneError } = await db
    .from("bid_results")
    .select("notice_no, notice_ord")
    .eq("source", source)
    .in("notice_no", opened.map((row) => row.notice_no));
  if (doneError) throw new Error(`개찰 결과 조회 실패: ${doneError.message}`);
  const has = new Set((done ?? []).map((row) => `${row.notice_no}|${row.notice_ord}`));

  // 이번에 수집한 공고를 먼저 처리한다.
  const prefer = new Set(preferNoticeNos);
  const todo = opened
    .filter((row) => !has.has(`${row.notice_no}|${row.notice_ord}`))
    .sort((a, b) => Number(prefer.has(b.notice_no)) - Number(prefer.has(a.notice_no)))
    .slice(0, MAX_OPENINGS_PER_RUN);

  let saved = 0;
  for (const row of todo) {
    const openings = await client.getOpenings(row.notice_no, row.notice_ord);
    if (openings.length === 0) {
      // 유찰 등으로 결과가 끝내 나오지 않는 공고는 빈 결과를 적어 두고 다시 묻지 않는다.
      const openAt = row.open_at ? new Date(row.open_at).getTime() : now.getTime();
      if (now.getTime() - openAt > GIVE_UP_AFTER_MS) {
        await saveOpening(db, source, {
          noticeNo: row.notice_no,
          noticeOrd: row.notice_ord,
          bidClassNo: "1",
          rebidNo: "000",
          basisAmount: null,
          plannedPrice: null,
          winnerName: null,
          winnerAmount: null,
          winnerRate: null,
          bidderCount: 0,
          openedAt: row.open_at,
          finalAwardDate: null,
          ranks: [],
        });
      }
      continue;
    }
    for (const opening of openings) await saveOpening(db, source, opening);
    saved += openings.length;
  }
  return saved;
}

/**
 * 품목이 여러 개인 공고의 품목별 수량과 단가를 받는다. 공고 목록은 첫 품목 것만 주기 때문이다.
 * 아직 받지 않은 공고를 최근 것부터 limit 건까지 받고, 받은 공고 수를 돌려준다.
 */
export async function collectNoticeItems(client: G2bClient, db: Db, source: string, limit: number): Promise<number> {
  const { data: todo, error } = await db
    .from("bid_notices")
    .select("id, notice_no, notice_ord")
    .eq("source", source)
    .gt("item_count", 1)
    .is("items_collected_at", null)
    .order("notice_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`품목별 수량 대상 조회 실패: ${error.message}`);
  if (!todo?.length) return 0;

  const { data: registered, error: itemsError } = await db.from("bid_items").select("id, detail_item_no");
  if (itemsError) throw new Error(`품목 조회 실패: ${itemsError.message}`);
  const itemIdByNo = new Map((registered ?? []).filter((item) => item.detail_item_no).map((item) => [item.detail_item_no as string, item.id as number]));

  for (const notice of todo) {
    const items = await client.getNoticeItems(notice.notice_no, notice.notice_ord);
    const { error: deleteError } = await db.from("bid_notice_items").delete().eq("source", source).eq("notice_no", notice.notice_no).eq("notice_ord", notice.notice_ord);
    if (deleteError) throw new Error(`품목별 수량 정리 실패: ${deleteError.message}`);
    if (items.length > 0) {
      const rows = items.map((item, index) => ({
        source,
        notice_no: notice.notice_no,
        notice_ord: notice.notice_ord,
        bid_class_no: item.bidClassNo,
        // 순번이 겹치는 공고가 있어도 저장되게 받은 순서로 다시 매긴다.
        seq: index + 1,
        item_no: item.itemNo,
        item_name: item.itemName,
        spec: item.spec,
        quantity: item.quantity,
        unit: item.unit,
        unit_price: item.unitPrice,
        delivery_place: item.deliveryPlace,
        matched_item_id: item.itemNo ? (itemIdByNo.get(item.itemNo) ?? null) : null,
      }));
      const { error: insertError } = await db.from("bid_notice_items").insert(rows);
      if (insertError) throw new Error(`품목별 수량 저장 실패: ${insertError.message}`);
    }
    const { error: markError } = await db.from("bid_notices").update({ items_collected_at: new Date().toISOString() }).eq("id", notice.id);
    if (markError) throw new Error(`품목별 수량 표시 실패: ${markError.message}`);
  }
  return todo.length;
}

/**
 * 개찰은 했지만 낙찰자가 아직 없던 결과를 다시 확인한다.
 * 적격심사는 개찰 뒤 며칠 걸리므로, 처음 받을 때 비어 있던 낙찰자를 여기서 채운다.
 * 오래 확인하지 않은 것부터 본다. 채운 건수를 돌려준다.
 */
async function recheckWinners(client: G2bClient, db: Db, source: string, now: Date): Promise<number> {
  const { data: pending, error } = await db
    .from("bid_results")
    .select("id, notice_no, notice_ord, bid_class_no, rebid_no")
    .eq("source", source)
    .is("winner_amount", null)
    .gt("bidder_count", 0)
    .gt("opened_at", new Date(now.getTime() - WINNER_CHECK_WINDOW_MS).toISOString())
    .order("collected_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(`낙찰자 미정 조회 실패: ${error.message}`);
  if (!pending?.length) return 0;

  const noticeNos = [...new Set(pending.map((row) => row.notice_no))].slice(0, MAX_WINNER_CHECKS_PER_RUN);
  let filled = 0;
  for (const noticeNo of noticeNos) {
    const winners = await client.getWinners(noticeNo);
    for (const row of pending.filter((r) => r.notice_no === noticeNo)) {
      const winner = winners.find((w) => w.noticeOrd === row.notice_ord && w.bidClassNo === row.bid_class_no && w.rebidNo === row.rebid_no);
      const patch: Record<string, unknown> = { collected_at: now.toISOString() };
      if (winner?.winnerAmount) {
        Object.assign(patch, { winner_name: winner.winnerName, winner_biz_no: winner.winnerBizNo ?? null, winner_amount: winner.winnerAmount, winner_rate: winner.winnerRate, final_award_date: winner.finalAwardDate });
        if (winner.bidderCount) patch.bidder_count = winner.bidderCount;
        filled++;
      }
      const { error: updateError } = await db.from("bid_results").update(patch).eq("id", row.id);
      if (updateError) throw new Error(`낙찰자 저장 실패: ${updateError.message}`);
    }
  }
  return filled;
}

/**
 * 마감 전인 공고의 참가 가능 지역과 면허 제한을 받는다(공고마다 API 2회). 받은 공고 수를 돌려준다.
 * 지나간 공고는 받지 않는다. 요약 표는 마감 전 공고를 볼 때 쓴다.
 */
export async function collectLimits(client: G2bClient, db: Db, source: string, now: Date, limit: number): Promise<number> {
  const { data, error } = await db
    .from("bid_notices")
    .select("id, notice_no, notice_ord")
    .eq("source", source)
    .eq("is_latest", true)
    .is("limits_checked_at", null)
    .gt("bid_close_at", now.toISOString())
    .order("bid_close_at")
    .limit(limit);
  if (error) throw new Error(`참가 제한 대상 조회 실패: ${error.message}`);
  let done = 0;
  for (const row of data ?? []) {
    const limits = await client.getNoticeLimits(row.notice_no, row.notice_ord);
    const { error: updateError } = await db.from("bid_notices").update({ regions: limits.regions, licenses: limits.licenses, limits_checked_at: new Date().toISOString() }).eq("id", row.id);
    if (updateError) throw new Error(`참가 제한 저장 실패: ${updateError.message}`);
    done += 1;
  }
  return done;
}

/**
 * 마감 전인 공고의 기초금액을 확인한다(공고마다 API 1회). 새로 채운 공고 수를 돌려준다.
 * 기초금액은 입찰 시작 무렵에 공개되므로, 아직 없는 공고는 다음 실행 때 다시 묻는다(가장 오래전에 물어본 공고부터).
 */
export async function collectBasisAmounts(client: G2bClient, db: Db, source: string, now: Date, limit: number): Promise<number> {
  const { data, error } = await db
    .from("bid_notices")
    .select("id, notice_no, notice_ord")
    .eq("source", source)
    .eq("is_latest", true)
    .is("basis", null)
    .gt("bid_close_at", now.toISOString())
    .order("basis_checked_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  if (error) throw new Error(`기초금액 대상 조회 실패: ${error.message}`);
  let filled = 0;
  for (const row of data ?? []) {
    const basis = await client.getBasisAmounts(row.notice_no, row.notice_ord);
    const patch: Record<string, unknown> = { basis_checked_at: new Date().toISOString() };
    if (basis.length > 0) patch.basis = basis;
    const { error: updateError } = await db.from("bid_notices").update(patch).eq("id", row.id);
    if (updateError) throw new Error(`기초금액 저장 실패: ${updateError.message}`);
    if (basis.length > 0) filled += 1;
  }
  return filled;
}

/**
 * 등록된 품목의 입찰 공고와 개찰 결과를 받아 DB에 저장하고, 실행 기록을 collection_runs 에 남긴다.
 * from 을 주면 그날부터 7일 치를, 주지 않으면 지금까지 최근 7일 치를 받는다.
 * 권한 확인은 부르는 쪽(서버 액션, 예약 실행 경로)에서 먼저 한다.
 */
export async function collectBids(options: { from?: Date; /** 예약 실행이면 true. 기록 이름을 '자동 수집'으로 남긴다 */ auto?: boolean } = {}): Promise<CollectSummary> {
  const usageLabel = options.auto ? "자동 수집" : "지금 수집";
  const startedAt = new Date();
  const client = getG2bClient();
  const source = client.mode === "real" ? "g2b" : "sample";

  try {
    const db = createCollectDb();
    const now = new Date();
    const { from, to } = getWindow(now, options.from);
    if (from.getTime() >= to.getTime()) throw new Error("수집 시작일이 오늘보다 뒤입니다.");
    if (client.mode === "sample") await assertSampleCollectAllowed(db);

    const { data: items, error: itemsError } = await db.from("bid_items").select("id, name, detail_item_no").eq("is_active", true).order("id");
    if (itemsError) throw new Error(`품목 조회 실패: ${itemsError.message}`);
    if (!items?.length) throw new Error("수집할 품목이 없습니다. bid_items 표에 품목을 넣어 주세요.");
    // 공고 목록은 품목마다 1회 이상, 개찰 결과는 공고마다 3회를 부른다.
    if (client.mode === "real") await assertG2bRoom(items.length + MAX_OPENINGS_PER_RUN * 3 + MAX_WINNER_CHECKS_PER_RUN + MAX_ITEM_FETCHES_PER_RUN + MAX_LIMIT_FETCHES_PER_RUN * 2 + MAX_BASIS_CHECKS_PER_RUN);

    // 한 공고가 여러 품목에 걸리면 먼저 걸린 품목으로 적는다.
    const found = new Map<string, { notice: G2bNotice; itemId: number | null }>();
    for (const item of items) {
      const notices = await client.listNotices({ from, to, itemNo: item.detail_item_no ?? undefined, keyword: item.detail_item_no ? undefined : item.name });
      for (const notice of notices) {
        const key = `${notice.noticeNo}|${notice.noticeOrd}`;
        if (!found.has(key)) found.set(key, { notice, itemId: item.id });
      }
    }

    const list = [...found.values()];
    const newNotices = await saveNotices(db, source, list, true);
    const openings = await collectOpenings(client, db, source, now, [...new Set(list.map((f) => f.notice.noticeNo))]);
    const winners = await recheckWinners(client, db, source, now);
    const itemized = await collectNoticeItems(client, db, source, MAX_ITEM_FETCHES_PER_RUN);
    const limited = await collectLimits(client, db, source, now, MAX_LIMIT_FETCHES_PER_RUN);
    const based = await collectBasisAmounts(client, db, source, now, MAX_BASIS_CHECKS_PER_RUN);
    // 요약은 조달청 수집이 끝난 뒤에 한다. 요약이 실패해도 수집은 성공으로 적는다.
    const summarized = await autoSummarize(db, source, now, MAX_AUTO_SUMMARIES_PER_RUN);
    // 업체 분석은 바뀐 개찰만 다시 집계한다. 집계가 실패하거나 남아도 수집은 성공으로 적는다(업체 분석 화면에서 이어서 한다).
    const analysis = await refreshAnalysis(db, source, ANALYSIS_BUDGET_MS).then(
      ({ remaining }) => (remaining > 0 ? `, 업체 집계 남음 ${remaining}건` : ""),
      (caught) => `, 업체 집계 실패(${caught instanceof Error ? caught.message : "알 수 없는 오류"})`,
    );

    const period = `${formatDate(from.toISOString())}~${formatDate(to.toISOString())}`;
    const note = `${options.auto ? "예약 실행. " : ""}${client.mode === "sample" ? "샘플 구현으로 실행. " : ""}공고일 ${period}, 품목 ${items.length}개, 새 공고 ${newNotices}건, 개찰 결과 ${openings}건, 낙찰자 확정 ${winners}건, 품목별 수량 ${itemized}건, 참가 제한 ${limited}건, 기초금액 ${based}건, 자동 요약 ${summarized.made}건${summarized.failed > 0 ? `(실패 ${summarized.failed}건)` : ""}${summarized.skipped > 0 ? `(공고서 없음 ${summarized.skipped}건)` : ""}${analysis}`;
    await recordCollectionRun({ source: BID_SOURCE, startedAt, success: true, itemCount: list.length, note });
    await recordUsage("g2b", usageLabel, client.callCount());

    return {
      ok: true,
      mode: client.mode,
      notices: list.length,
      newNotices,
      openings,
      message: `공고 ${list.length}건을 받았습니다(새 공고 ${newNotices}건). 개찰 결과 ${openings}건을 저장했습니다.${winners > 0 ? ` 미정이던 낙찰자 ${winners}건을 채웠습니다.` : ""}${summarized.made > 0 ? ` 공고서 ${summarized.made}건을 요약했습니다.` : ""}${summarized.note ? ` ${summarized.note}` : ""}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";
    await recordCollectionRun({ source: BID_SOURCE, startedAt, success: false, error: message, note: [options.auto ? "예약 실행" : "", client.mode === "sample" ? "샘플 구현으로 실행" : ""].filter(Boolean).join(". ") || undefined });
    await recordUsage("g2b", `${usageLabel}(실패)`, client.callCount());
    return { ok: false, mode: client.mode, notices: 0, newNotices: 0, openings: 0, message: `수집에 실패했습니다: ${message}` };
  }
}
