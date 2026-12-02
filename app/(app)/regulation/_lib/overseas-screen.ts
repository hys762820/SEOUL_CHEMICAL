// 해외 규제 탭 자료 읽기(서버에서만, 읽기만). 표 regulation_overseas_docs 와 실행 기록(collection_runs)의 regulation-overseas-*.
//
// - 거르기(모두 DB 질의): 나라(?country=), 품목(?item=19,2: item_nos 에 하나라도 있으면), 기간(처음 본 날 first_seen_at, 서울 날짜, 기본 최근 30일).
// - 나라 버튼의 건수 = 지금 품목·기간 조건에서 나라마다 줄 수(나라 거르기는 빼고 센다).
// - 정렬: 처음 본 날(서울 날짜) 최신 순 → 발행일 최신 순 → id. 한 페이지 20줄(맞는 줄의 id·날짜만 읽어 정렬한 뒤 그 페이지 줄만 읽는다).
// - "새 문서": 처음 본 날이 최근 7일이고, 그 사이트의 처음 실행(기준 저장)에서 넣은 줄이 아닌 것.
//   기준 저장 줄 = note 가 "기준 저장"을 담은 그 사이트의 실행 기록(시작~끝) 사이에 처음 본 줄.

import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_BY_SOURCE, type OverseasSource } from "../_adapters/overseas/common";
import type { OverseasCountry } from "../_components/view";
import { OVERSEAS_RUN_PREFIX } from "./failure-streak";
import { OVERSEAS_TABLE } from "./overseas-check";
import { PAGE_SIZE, periodRange, type PeriodRange } from "./screen-data";
import type { Period } from "../_components/view";

export const OVERSEAS_NEW_DAYS = 7;

export type OverseasRow = {
  id: number;
  source: OverseasSource;
  country: string;
  countryKo: string;
  siteKo: string;
  title: string;
  docType: string;
  issuer: string;
  publishedOn: string | null;
  url: string;
  itemNos: number[];
  firstSeenAt: string;
  isNew: boolean;
};

export type OverseasPage = {
  rows: OverseasRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  countryCounts: Record<string, number>; // 나라 코드 → 줄 수(지금 품목·기간 조건)
  allCount: number;
  lastCheckedAt: string | null; // 해외 실행이 가장 최근에 끝난 시각
  auAccessedOn: string | null; // 호주 자료를 마지막으로 받은 날(서울 날짜, CC BY 표기용)
};

type BaselineWindow = { from: number; to: number };

const SEOUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabase 질의 빌더 타입이 길어 여기서만 any (screen-data.ts 와 같음)
function applyFilter<Q extends { in: any; gte: any; lt: any; overlaps: any; eq: any }>(
  q: Q,
  f: { country: OverseasCountry | null; items: number[]; range: PeriodRange },
): Q {
  let r = q.eq("is_active", true);
  if (f.country) r = r.eq("country", f.country);
  if (f.items.length) r = r.overlaps("item_nos", f.items);
  if (f.range.since) r = r.gte("first_seen_at", f.range.since);
  if (f.range.until) r = r.lt("first_seen_at", f.range.until);
  return r;
}

/** 실행 기록에서: 사이트별 기준 저장 시간 범위, 마지막으로 끝난 시각, 호주 마지막 성공 날. */
async function loadOverseasRuns(db: SupabaseClient): Promise<{
  baseline: Map<string, BaselineWindow>;
  lastCheckedAt: string | null;
  auAccessedOn: string | null;
}> {
  const { data, error } = await db
    .from("collection_runs")
    .select("source, started_at, finished_at, success, note")
    .like("source", `${OVERSEAS_RUN_PREFIX}%`)
    .order("started_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  const baseline = new Map<string, BaselineWindow>();
  let lastCheckedAt: string | null = null;
  let auAccessedOn: string | null = null;
  for (const r of data ?? []) {
    const source = String(r.source).slice(OVERSEAS_RUN_PREFIX.length);
    const finished = r.finished_at ? String(r.finished_at) : null;
    if (finished && (!lastCheckedAt || finished > lastCheckedAt)) lastCheckedAt = finished;
    if (source === "au-frl" && r.success && finished && !auAccessedOn) auAccessedOn = SEOUL_DAY.format(new Date(finished));
    if (String(r.note ?? "").includes("기준 저장") && finished) {
      // 같은 사이트에 기준 저장 기록이 여럿이면(처음 실행이 실패해 다시 한 경우) 가장 이른 것
      baseline.set(source, { from: new Date(String(r.started_at)).getTime(), to: new Date(finished).getTime() + 60_000 });
    }
  }
  return { baseline, lastCheckedAt, auAccessedOn };
}

export async function loadOverseasPage(
  db: SupabaseClient,
  opts: { country: OverseasCountry | null; items: number[]; period: Period; from: string | null; to: string | null; page: number; today: string },
): Promise<OverseasPage> {
  const range = periodRange(opts, opts.today);
  // 나라·품목·기간에 맞는 줄의 id·나라·처음 본 시각·발행일만 읽어 나라별 건수를 세고 정렬한다
  // (정렬이 "처음 본 날(서울 날짜)" 기준이라 DB 정렬만으로는 안 된다. 사이트마다 저장 시각이 몇 초씩 달라도 같은 날이면 발행일 순).
  const [runs, keysRes] = await Promise.all([
    loadOverseasRuns(db),
    applyFilter(db.from(OVERSEAS_TABLE).select("id, country, first_seen_at, published_on"), { country: null, items: opts.items, range }).limit(10_000),
  ]);
  if (keysRes.error) throw new Error(`해외 문서 읽기 실패: ${keysRes.error.message}`);
  const keys = (keysRes.data ?? []).map((r) => ({
    id: Number(r.id),
    country: String(r.country),
    day: SEOUL_DAY.format(new Date(String(r.first_seen_at))),
    published: r.published_on ? String(r.published_on) : "",
  }));
  const countryCounts: Record<string, number> = {};
  for (const k of keys) countryCounts[k.country] = (countryCounts[k.country] ?? 0) + 1;
  const allCount = keys.length;
  const listed = (opts.country ? keys.filter((k) => k.country === opts.country) : keys).sort(
    (a, b) => b.day.localeCompare(a.day) || b.published.localeCompare(a.published) || b.id - a.id,
  );
  const total = listed.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(opts.page, pageCount);
  const pageIds = listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((k) => k.id);
  const order = new Map(pageIds.map((id, i) => [id, i]));
  const { data: rawRows, error } = pageIds.length
    ? await db
        .from(OVERSEAS_TABLE)
        .select("id, source, country, title, doc_type, issuer, published_on, url, item_nos, first_seen_at")
        .in("id", pageIds)
    : { data: [], error: null };
  if (error) throw new Error(`해외 문서 읽기 실패: ${error.message}`);
  const data = [...(rawRows ?? [])].sort((a, b) => (order.get(Number(a.id)) ?? 0) - (order.get(Number(b.id)) ?? 0));
  const newSince = new Date(`${opts.today}T00:00:00+09:00`).getTime() - (OVERSEAS_NEW_DAYS - 1) * 86_400_000;
  const rows: OverseasRow[] = (data ?? []).map((r) => {
    const source = String(r.source) as OverseasSource;
    const site = SITE_BY_SOURCE[source];
    const seen = new Date(String(r.first_seen_at)).getTime();
    const b = runs.baseline.get(source);
    const inBaseline = b ? seen >= b.from && seen <= b.to : false;
    return {
      id: Number(r.id),
      source,
      country: String(r.country),
      countryKo: site?.countryKo ?? String(r.country),
      siteKo: site?.siteKo ?? source,
      title: String(r.title),
      docType: String(r.doc_type ?? ""),
      issuer: String(r.issuer ?? ""),
      publishedOn: r.published_on ? String(r.published_on) : null,
      url: String(r.url),
      itemNos: Array.isArray(r.item_nos) ? (r.item_nos as number[]).map(Number) : [],
      firstSeenAt: String(r.first_seen_at),
      isNew: seen >= newSince && !inBaseline,
    };
  });
  return {
    rows,
    total,
    page,
    pageCount,
    pageSize: PAGE_SIZE,
    countryCounts,
    allCount,
    lastCheckedAt: runs.lastCheckedAt,
    auAccessedOn: runs.auAccessedOn,
  };
}
