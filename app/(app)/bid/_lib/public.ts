import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "./format";
import { currentSource, getLastRuns, listItems } from "./queries";

/**
 * 입찰이 다른 분야와 홈에 내놓는 값. 밖에서는 이 파일만 불러 쓴다.
 * 값만 돌려주고 화면 조각은 돌려주지 않는다. 로그인 확인(requireAllowedUser)은 부르는 화면이 한다.
 * DB에 저장된 값만 읽고 조달청 API는 부르지 않는다.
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
