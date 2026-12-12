import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "./format";
import { currentSource, getLastRuns, listItems } from "./queries";
import { addItem, checkItemNo, listAllItems, searchCatalogCandidates, searchItemCandidates, setItemActive, type CatalogSearch, type ItemCandidate, type ItemChange, type ItemNoCheck } from "./items";

/**
 * 입찰이 다른 분야와 홈에 내놓는 값. 밖에서는 이 파일만 불러 쓴다.
 * 값만 돌려주고 화면 조각은 돌려주지 않는다. 로그인 확인(requireAllowedUser)은 부르는 화면이 한다.
 * DB에 저장된 값만 읽고 조달청 API는 부르지 않는다. 다만 아래 '품목' 함수 중 searchBidCatalog, checkBidItemNo, addBidItem 은 조달청 API를 한 번 부른다(하루 한도에 센다).
 * 함수 이름이나 돌려주는 값을 바꿀 때는 쓰는 쪽 담당(홈: minji)에게 먼저 알린다.
 */

/** 신규 공고 한 건. 정정된 공고는 가장 최근 차수의 내용이다. */
export type BidNewNotice = {
  id: number;
  noticeName: string;
  demandInstName: string | null;
  /** 수집 품목 이름. 예: 염화칼슘 */
  itemName: string | null;
  /** 처음 게시된 일시(ISO) */
  postedAt: string;
  /** 입찰 마감 일시(ISO) */
  closeAt: string | null;
  /** 공고 상세 화면 주소 */
  href: string;
};

export type BidNewNotices = {
  /** 오늘(서울 날짜) 게시된 공고 */
  today: { date: string; count: number; notices: BidNewNotice[] };
  /** 어제(서울 날짜) 게시된 공고. 주말·공휴일 다음 날에는 대개 0건이다 */
  yesterday: { date: string; count: number; notices: BidNewNotice[] };
  /** 마지막으로 성공한 수집 시각(ISO). 수집 전에는 건수가 0으로 나오므로 함께 보여 준다 */
  lastCollectedAt: string | null;
  /** 조달청 인증키가 없어 샘플 자료를 읽은 경우 */
  isSample: boolean;
};

/** notices 에 싣는 최대 건수. count 는 전체 건수다. */
export const BID_NEW_NOTICE_LIST_LIMIT = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

type Row = {
  id: number;
  notice_no: string;
  notice_ord: string;
  notice_kind: string | null;
  notice_name: string;
  demand_inst_name: string | null;
  notice_at: string;
  bid_close_at: string | null;
  matched_item_id: number | null;
};

/** 서울 날짜(YYYY-MM-DD)에서 며칠 앞뒤의 날짜 */
function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * 신규 공고. 조달청에 처음 게시된 날(서울 날짜, 0시에 바뀜)이 오늘인 공고와 어제인 공고.
 * - 정정 공고는 새 공고로 세지 않고, 처음 게시된 날의 공고 한 건으로 센다.
 * - 취소된 공고, 이미 마감된 공고, '사용 안 함'으로 끈 품목의 공고는 세지 않는다.
 * - 그보다 앞서 게시된 공고는 내놓지 않는다. 입찰 공고 화면에서 본다.
 */
export async function getBidNewNotices(now: Date = new Date()): Promise<BidNewNotices> {
  const db = createSupabaseAdminClient();
  const source = currentSource();
  const today = formatDate(now.toISOString());
  const yesterday = shiftDate(today, -1);
  const since = new Date(`${yesterday}T00:00:00+09:00`).toISOString();

  // 어제 0시(서울) 이후에 게시된 모든 차수. 서버가 한 번에 1,000줄까지만 주므로 끊어 읽는다.
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("bid_notices")
      .select("id, notice_no, notice_ord, notice_kind, notice_name, demand_inst_name, notice_at, bid_close_at, matched_item_id")
      .eq("source", source)
      .gte("notice_at", since)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`신규 공고 조회 실패: ${error.message}`);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }

  const [items, runs] = await Promise.all([listItems(), getLastRuns()]);
  const itemNames = new Map(items.map((item) => [item.id, item.name]));

  // 공고번호마다 가장 이른 차수(처음 게시)와 가장 늦은 차수(지금 내용)
  const byNo = new Map<string, { first: Row; latest: Row }>();
  for (const row of rows) {
    const known = byNo.get(row.notice_no);
    if (!known) byNo.set(row.notice_no, { first: row, latest: row });
    else {
      if (row.notice_ord < known.first.notice_ord) known.first = row;
      if (row.notice_ord > known.latest.notice_ord) known.latest = row;
    }
  }

  // 가장 이른 차수가 정정·취소 공고면 처음 게시는 어제보다 앞이다. 새 공고가 아니다.
  const posted = [...byNo.values()].filter(({ first }) => first.notice_kind !== "변경공고" && first.notice_kind !== "취소공고");

  const todayList: BidNewNotice[] = [];
  const yesterdayList: BidNewNotice[] = [];
  for (const { first, latest } of posted) {
    if (latest.notice_kind === "취소공고") continue;
    if (latest.bid_close_at && latest.bid_close_at < now.toISOString()) continue;
    if (latest.matched_item_id !== null && !itemNames.has(latest.matched_item_id)) continue;
    const date = formatDate(first.notice_at);
    const target = date === today ? todayList : date === yesterday ? yesterdayList : null;
    target?.push({
      id: latest.id,
      noticeName: latest.notice_name,
      demandInstName: latest.demand_inst_name,
      itemName: latest.matched_item_id === null ? null : (itemNames.get(latest.matched_item_id) ?? null),
      postedAt: first.notice_at,
      closeAt: latest.bid_close_at,
      href: `/bid/detail?id=${latest.id}`,
    });
  }
  const newestFirst = (a: BidNewNotice, b: BidNewNotice) => (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : b.id - a.id);
  todayList.sort(newestFirst);
  yesterdayList.sort(newestFirst);

  return {
    today: { date: today, count: todayList.length, notices: todayList.slice(0, BID_NEW_NOTICE_LIST_LIMIT) },
    yesterday: { date: yesterday, count: yesterdayList.length, notices: yesterdayList.slice(0, BID_NEW_NOTICE_LIST_LIMIT) },
    lastCollectedAt: runs.lastSuccessAt,
    isSample: source === "sample",
  };
}

// ---------------------------------------------------------------------------
// 품목: 환경설정 › 나라장터 입찰 탭이 입찰 품목(bid_items)을 바로 보고 바꿀 때 쓴다(2026-12-12).
// 켜고 끄거나 추가하면 다음 정각 수집부터 반영된다. 품목은 지우지 않고 끄기만 한다(이미 받은 공고와 업체 분석 집계를 지키려고).
// 업체 분석 횟수는 매시 자동 집계가 맞춘다(품목이 바뀐 개찰도 다시 셈, 2026-12-12). 손으로 다시 집계할 필요는 없다.
// by 에는 로그인한 사람의 메일을 넘긴다(마지막 변경에 남고, 조달청 API 사용량에 센다).

/** 입찰 품목 하나 */
export type BidItem = {
  /** 세부품명번호(숫자 10자리). 품목을 가리키는 열쇠 */
  no: string;
  name: string;
  /** 켜져 있으면 이 품목의 공고를 수집한다 */
  active: boolean;
  /** 지금까지 받은 공고 수(정정 전 차수는 빼고 셈) */
  noticeCount: number;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type BidItemChange = ItemChange;
export type BidItemCandidate = ItemCandidate;
export type BidCatalogSearch = CatalogSearch;
export type BidItemNoCheck = ItemNoCheck;

/** 등록된 입찰 품목 전부(켜진 것과 끈 것). 번호가 없는 옛 품목은 빼고 준다. */
export async function listBidItems(): Promise<BidItem[]> {
  const db = createSupabaseAdminClient();
  const source = currentSource();
  const rows = (await listAllItems()).filter((row) => row.detail_item_no);
  const counts = await Promise.all(
    rows.map(async (row) => {
      const { count, error } = await db.from("bid_notices").select("id", { count: "exact", head: true }).eq("source", source).eq("matched_item_id", row.id).eq("is_latest", true);
      if (error) throw new Error(`품목별 공고 수 조회 실패: ${error.message}`);
      return count ?? 0;
    }),
  );
  return rows.map((row, index) => ({
    no: row.detail_item_no as string,
    name: row.name,
    active: row.is_active,
    noticeCount: counts[index],
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  }));
}

/** 품목을 켜거나 끈다. no 는 세부품명번호 */
export function setBidItemActive(no: string, active: boolean, by: string): Promise<BidItemChange> {
  return setItemActive({ no }, active, by);
}

/** 품목을 추가한다. 조달청 물품 목록에서 번호를 확인하고 이름을 채운다(API 1회). 없는 번호는 막는다. 꺼 둔 품목이면 다시 켠다. name 은 찾기 목록에서 고른 이름(조달청에 묻지 못했을 때만 쓴다) */
export function addBidItem(no: string, name: string, by: string): Promise<BidItemChange> {
  return addItem(no, name, by);
}

/** 지금까지 받은 공고에 나온 품목에서 이름으로 찾는다(두 글자 이상, API 안 부름). */
export function searchBidItemsInNotices(word: string): Promise<BidItemCandidate[]> {
  return searchItemCandidates(word);
}

/** 조달청 물품 목록에서 이름으로 찾는다(두 글자 이상, API 1회). 조달청에 묻지 못하면 받은 공고에서 찾은 것을 주고 problem 에 이유를 적는다. */
export function searchBidCatalog(word: string, by: string): Promise<BidCatalogSearch> {
  return searchCatalogCandidates(word, by);
}

/** 세부품명번호가 조달청 물품 목록에 있는지만 확인한다(API 1회, 저장 안 함). 추가 전에 이름을 미리 보여 줄 때 쓴다. */
export function checkBidItemNo(no: string, by: string): Promise<BidItemNoCheck> {
  return checkItemNo(no.replace(/[\s-]/g, ""), by);
}
