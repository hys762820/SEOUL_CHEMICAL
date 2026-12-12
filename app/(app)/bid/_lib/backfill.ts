import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createCollectDb } from "./collect-db";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { getG2bClient, type G2bAward, type G2bContract } from "../_adapters/g2b";
import { G2B_DAILY_LIMIT, recordUsage, usedToday } from "./usage";
import { saveNotices } from "./collect";

/**
 * 과거 자료 수집. 주 단위로 공고 목록과 낙찰 목록을 받는다. 계약은 그 뒤에 낙찰 공고마다 공고번호로 찾는다.
 * - 조달청 API는 하루 호출 한도가 있어, 하루 상한을 정해 두고 조금씩 나눠 받는다.
 * - 최근 주부터 거꾸로 받는다. 받은 주는 bid_backfill_weeks 에 적어 두고 다음에 이어서 받는다.
 * - 전체 순위는 받지 않는다. 개찰 결과 화면에서 공고를 열 때 따로 받는다.
 */

export const BACKFILL_SOURCE = "g2b-bids-backfill";
/** 거슬러 올라갈 주 수(5년) */
export const BACKFILL_WEEKS = 260;
/** 하루 호출 상한의 기본값 */
export const DEFAULT_DAILY_CAP = 10_000;
/** 한 번 실행에 쓰는 호출 수. 화면이 이 단위로 되풀이해 부른다. */
const CALLS_PER_CHUNK = 10;

const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;

type Db = ReturnType<typeof createSupabaseAdminClient>;
type Kind = "notice" | "award";
/** 계약이 없던 공고를 다시 찾아보는 기간과 간격. 낙찰 뒤 계약까지 몇 주 걸린다. */
const CONTRACT_RECHECK_WINDOW_MS = 90 * DAY;
const CONTRACT_RECHECK_GAP_MS = 7 * DAY;
type Item = { id: number; name: string; detail_item_no: string | null };
type Task = { kind: Kind; item: Item; weekStart: string };
type DoneRow = { kind: Kind; item_id: number; week_start: string; calls: number; done_at: string };

/** 그 시각이 속한 주의 월요일(서울 날짜) YYYY-MM-DD */
function mondayOf(date: Date): string {
  const shifted = new Date(date.getTime() + KST);
  const day = (shifted.getUTCDay() + 6) % 7; // 월요일 0
  return new Date(shifted.getTime() - day * DAY).toISOString().slice(0, 10);
}

/** 서울 날짜 YYYY-MM-DD 의 0시 */
function seoulMidnight(day: string): Date {
  return new Date(`${day}T00:00:00+09:00`);
}

/** 지난주부터 거꾸로 BACKFILL_WEEKS 주의 월요일 */
function weekStarts(now: Date): string[] {
  const thisMonday = seoulMidnight(mondayOf(now)).getTime();
  return Array.from({ length: BACKFILL_WEEKS }, (_, i) => new Date(thisMonday - (i + 1) * 7 * DAY + KST).toISOString().slice(0, 10));
}

async function loadDone(db: Db): Promise<DoneRow[]> {
  const all: DoneRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("bid_backfill_weeks").select("kind, item_id, week_start, calls, done_at").order("id").range(from, from + 999);
    if (error) throw new Error(`수집 진행 기록 조회 실패: ${error.message}`);
    all.push(...((data ?? []) as DoneRow[]));
    if (!data || data.length < 1000) break;
  }
  return all;
}

export type BackfillState = {
  /** 오늘(서울 날짜) 조달청 API를 부른 횟수. 지금 수집, 전체 순위 받기, 계약 찾기도 합친다. */
  callsToday: number;
  /** 공고·낙찰: 받은 (품목×주) 수 / 전체 */
  mainDone: number;
  mainTotal: number;
  /** 계약: 계약을 찾아본 낙찰 공고 수 / 낙찰자가 있는 공고 수 */
  contractDone: number;
  contractTotal: number;
  /** 공고와 낙찰을 모두 받은 가장 오래된 주의 월요일 */
  reachedWeek: string | null;
};

/** 계약을 찾아볼 낙찰 공고. 최근 개찰부터. */
async function planContracts(db: Db, now: Date): Promise<{ todo: string[]; total: number }> {
  type Row = { notice_no: string; opened_at: string | null; contract_checked_at: string | null };
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("bid_results")
      .select("notice_no, opened_at, contract_checked_at")
      .eq("source", "g2b")
      .not("winner_amount", "is", null)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`낙찰 조회 실패: ${error.message}`);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  const linked = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("bid_contracts").select("notice_no").eq("source", "g2b").not("notice_no", "is", null).order("id").range(from, from + 999);
    if (error) throw new Error(`계약 조회 실패: ${error.message}`);
    for (const row of data ?? []) linked.add(row.notice_no as string);
    if (!data || data.length < 1000) break;
  }

  // 입찰 분류가 여럿인 공고는 줄이 여러 개다. 공고 하나로 모은다.
  const byNotice = new Map<string, { openedAt: number; checkedAt: number | null }>();
  for (const row of rows) {
    const openedAt = row.opened_at ? new Date(row.opened_at).getTime() : 0;
    const checkedAt = row.contract_checked_at ? new Date(row.contract_checked_at).getTime() : null;
    const current = byNotice.get(row.notice_no);
    byNotice.set(row.notice_no, {
      openedAt: Math.max(openedAt, current?.openedAt ?? 0),
      checkedAt: current && (current.checkedAt === null || checkedAt === null) ? null : checkedAt,
    });
  }
  const todo = [...byNotice.entries()]
    .filter(([noticeNo, row]) => {
      if (row.checkedAt === null) return true;
      const recent = now.getTime() - row.openedAt < CONTRACT_RECHECK_WINDOW_MS;
      return recent && !linked.has(noticeNo) && now.getTime() - row.checkedAt > CONTRACT_RECHECK_GAP_MS;
    })
    .sort((a, b) => b[1].openedAt - a[1].openedAt)
    .map(([noticeNo]) => noticeNo);
  return { todo, total: byNotice.size };
}

async function plan(db: Db, now: Date): Promise<{ state: BackfillState; todo: Task[]; contractTodo: string[] }> {
  const { data: items, error } = await db.from("bid_items").select("id, name, detail_item_no").eq("is_active", true).order("id");
  if (error) throw new Error(`품목 조회 실패: ${error.message}`);
  const list = ((items ?? []) as Item[]).filter((item) => item.detail_item_no);

  const done = await loadDone(db);
  const doneKeys = new Set(done.map((row) => `${row.kind}|${row.item_id}|${row.week_start}`));
  const callsToday = await usedToday("g2b", now);

  const weeks = weekStarts(now);
  const todo: Task[] = [];
  let reachedWeek: string | null = null;
  let unbroken = true;
  for (const weekStart of weeks) {
    let weekComplete = true;
    for (const item of list) {
      for (const kind of ["notice", "award"] as const) {
        if (!doneKeys.has(`${kind}|${item.id}|${weekStart}`)) {
          todo.push({ kind, item, weekStart });
          weekComplete = false;
        }
      }
    }
    if (unbroken && weekComplete && list.length > 0) reachedWeek = weekStart;
    else unbroken = false;
  }

  const mainTotal = weeks.length * list.length * 2;
  const contracts = await planContracts(db, now);
  const contractTodo = contracts.todo;
  const contractTotal = contracts.total;
  return {
    state: { callsToday, mainDone: mainTotal - todo.length, mainTotal, contractDone: contractTotal - contractTodo.length, contractTotal, reachedWeek },
    todo,
    contractTodo,
  };
}

export async function getBackfillState(now: Date): Promise<BackfillState> {
  return (await plan(createSupabaseAdminClient(), now)).state;
}

async function saveAwards(db: Db, source: string, awards: G2bAward[]): Promise<void> {
  if (awards.length === 0) return;
  // 기초금액·예정가격·순위는 건드리지 않는다(전체 순위를 받은 줄을 덮어쓰지 않게).
  const rows = awards.map((award) => ({
    source,
    notice_no: award.noticeNo,
    notice_ord: award.noticeOrd,
    bid_class_no: award.bidClassNo,
    rebid_no: award.rebidNo,
    winner_name: award.winnerName,
    winner_biz_no: award.winnerBizNo ?? null,
    winner_amount: award.winnerAmount,
    winner_rate: award.winnerRate,
    bidder_count: award.bidderCount,
    opened_at: award.openedAt,
    final_award_date: award.finalAwardDate,
  }));
  const unique = [...new Map(rows.map((row) => [`${row.notice_no}|${row.notice_ord}|${row.bid_class_no}|${row.rebid_no}`, row])).values()];
  const { error } = await db.from("bid_results").upsert(unique, { onConflict: "source,notice_no,notice_ord,bid_class_no,rebid_no" });
  if (error) throw new Error(`낙찰 저장 실패: ${error.message}`);
}

/** keepExisting 을 주면 이미 있는 계약 줄은 건드리지 않는다(업체 이름이 있는 줄을 빈 줄로 덮지 않게). */
export async function saveContracts(db: Db, source: string, contracts: G2bContract[], itemId: number | null, options: { keepExisting?: boolean } = {}): Promise<void> {
  if (contracts.length === 0) return;
  const rows = contracts.map((contract) => ({
    source,
    contract_no: contract.contractNo,
    unty_contract_no: contract.untyContractNo,
    notice_no: contract.noticeNo,
    contract_name: contract.name,
    contract_date: contract.contractDate,
    amount: contract.amount,
    contract_method: contract.method,
    inst_name: contract.instName,
    suppliers: contract.suppliers,
    detail_url: contract.detailUrl,
    matched_item_id: itemId,
    collected_at: new Date().toISOString(),
  }));
  const unique = [...new Map(rows.map((row) => [row.contract_no, row])).values()];
  const { error } = await db.from("bid_contracts").upsert(unique, { onConflict: "source,contract_no", ignoreDuplicates: options.keepExisting === true });
  if (error) throw new Error(`계약 저장 실패: ${error.message}`);
}

/** 낙찰 공고 1건의 계약을 공고번호로 찾아 저장한다(API 1회). 찾아본 시각을 적는다. 저장한 계약 수를 돌려준다. */
export async function fetchNoticeContracts(client: ReturnType<typeof getG2bClient>, db: Db, source: string, noticeNo: string): Promise<G2bContract[]> {
  const contracts = await client.listNoticeContracts(noticeNo);
  const { data: notice } = await db.from("bid_notices").select("matched_item_id").eq("source", source).eq("notice_no", noticeNo).eq("is_latest", true).maybeSingle();
  await saveContracts(db, source, contracts, (notice?.matched_item_id as number | null) ?? null, { keepExisting: true });
  const { error } = await db.from("bid_results").update({ contract_checked_at: new Date().toISOString() }).eq("source", source).eq("notice_no", noticeNo);
  if (error) throw new Error(`계약 확인 기록 저장 실패: ${error.message}`);
  return contracts;
}

export type BackfillResult = {
  ok: boolean;
  /** 더 받을 것이 없거나 오늘 상한에 닿아 멈춰야 하면 true */
  stop: boolean;
  message: string;
  state: BackfillState | null;
  /** 이번 묶음에서 부른 횟수와 받은 건수. 예약 실행이 합계를 낸다 */
  calls?: number;
  saved?: number;
};

/**
 * 과거 자료를 한 묶음(호출 약 10회) 받는다. 권한 확인은 부르는 쪽에서 먼저 한다.
 * withContracts 가 true 이면 공고·낙찰을 모두 받은 뒤 낙찰 공고의 계약을 찾는다(공고당 1회).
 */
export async function runBackfillChunk(options: {
  dailyCap: number;
  withContracts: boolean;
  /** 한 번에 처리할 일 수(대개 일 하나에 호출 1회). 기본은 화면용 10 */
  chunkCalls?: number;
  /** 예약 실행이면 true. 호출 기록 이름에 '(자동)'을 붙이고, 묶음마다 collection_runs 를 남기지 않는다(부르는 쪽이 한 줄로 남긴다). */
  auto?: boolean;
}): Promise<BackfillResult> {
  const chunk = Math.max(1, Math.floor(options.chunkCalls ?? CALLS_PER_CHUNK));
  const label = options.auto ? "과거 자료 받기(자동)" : "과거 자료 받기";
  const startedAt = new Date();
  const client = getG2bClient();
  if (client.mode !== "real") {
    return { ok: false, stop: true, message: "샘플 자료 상태에서는 과거 자료를 받지 않습니다. 공공데이터포털 인증키가 필요합니다.", state: null };
  }

  const db = createCollectDb();
  let calls = 0;
  let saved = 0;
  try {
    const { state, todo, contractTodo } = await plan(db, startedAt);
    const contractQueue = todo.length === 0 && options.withContracts ? contractTodo : [];
    if (todo.length === 0 && contractQueue.length === 0) {
      return { ok: true, stop: true, message: contractTodo.length > 0 ? "공고와 낙찰은 모두 받았습니다. 계약은 아직 받지 않았습니다." : "받을 과거 자료가 없습니다.", state };
    }
    const cap = Math.min(options.dailyCap, G2B_DAILY_LIMIT);
    const room = cap - state.callsToday;
    if (room <= 0) {
      return { ok: true, stop: true, message: `오늘 상한 ${cap}회에 닿았습니다(오늘 조달청 API ${state.callsToday}회 사용).`, state };
    }

    for (const noticeNo of contractQueue.slice(0, Math.min(chunk, room))) {
      const before = client.callCount();
      saved += (await fetchNoticeContracts(client, db, "g2b", noticeNo)).length;
      calls += client.callCount() - before;
    }

    for (const task of todo.slice(0, Math.min(chunk, room))) {
      const from = seoulMidnight(task.weekStart);
      const to = new Date(from.getTime() + 7 * DAY - 60 * 1000);
      let rowCount = 0;
      const before = client.callCount();
      if (task.kind === "notice") {
        const notices = await client.listNotices({ from, to, itemNo: task.item.detail_item_no ?? undefined });
        await saveNotices(db, "g2b", notices.map((notice) => ({ notice, itemId: task.item.id })));
        rowCount = notices.length;
      } else {
        const awards = await client.listAwards({ from, to, itemNo: task.item.detail_item_no ?? undefined });
        await saveAwards(db, "g2b", awards);
        rowCount = awards.length;
      }
      const taskCalls = client.callCount() - before;
      calls += taskCalls;
      saved += rowCount;
      const { error } = await db
        .from("bid_backfill_weeks")
        .upsert({ kind: task.kind, item_id: task.item.id, week_start: task.weekStart, calls: taskCalls, row_count: rowCount, done_at: new Date().toISOString() }, { onConflict: "kind,item_id,week_start" });
      if (error) throw new Error(`수집 진행 기록 저장 실패: ${error.message}`);
    }

    await recordUsage("g2b", label, client.callCount());
    const after = (await plan(db, new Date())).state;
    if (!options.auto) await recordCollectionRun({ source: BACKFILL_SOURCE, startedAt, success: true, itemCount: saved, note: `호출 ${calls}회, ${saved}건. 오늘 ${after.callsToday}회` });
    const stop = after.callsToday >= cap;
    return { ok: true, stop, message: `호출 ${calls}회로 ${saved}건을 받았습니다. 오늘 ${after.callsToday}/${cap}회.`, state: after, calls, saved };
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";
    if (!options.auto) await recordCollectionRun({ source: BACKFILL_SOURCE, startedAt, success: false, error: message, itemCount: saved, note: `호출 ${calls}회 뒤 중단` });
    await recordUsage("g2b", `${label}(실패)`, client.callCount());
    return { ok: false, stop: true, message: `과거 자료 수집이 멈췄습니다: ${message}`, state: null, calls, saved };
  }
}
