// 해외 규제 탭 자료 읽기(서버에서만, 읽기만). 표 regulation_overseas_docs 와 실행 기록(collection_runs)의 regulation-overseas-*.
//
// - 기간(처음 본 날 first_seen_at, 서울 날짜, 기본 최근 30일)은 DB 질의로 거르고, 그 안의 줄의 id·나라·사이트·처음 본 시각·발행일·종류·품목만 읽어
//   나머지 거르기·건수·정렬을 여기서 한다(줄 수가 많지 않고, 종류는 사이트마다 doc_type 모양이 달라 DB로 거를 수 없다).
//   나라(?country=US,JP 여러 개), 문서 종류(?dtype=한국어 이름, overseas-doc-kinds.ts), 관련 품목(?item=19,2: item_nos 에 하나라도 있으면).
// - 건수(나라 버튼·머리줄 메뉴): 그 칸의 거르기만 빼고 나머지 조건을 건 줄 수(나라 건수는 종류·품목 조건, 종류 건수는 나라·품목 조건, 품목 건수는 나라·종류 조건).
// - 정렬(?sort=): 기본 pub 공포일(published_on) 최신 / pub_old 공포일 오래된 순 / eff 시행일(effective_on) 최신 / eff_old 시행일 오래된 순.
//   값이 없는 줄("-")은 방향과 상관없이 늘 뒤. 같으면 공포일 최신 → id.
//   한 페이지 20줄(정렬한 뒤 그 페이지 줄만 전부 읽는다).
// - "새 문서": 처음 본 날이 최근 7일이고, 그 사이트의 처음 실행(기준 저장)에서 넣은 줄이 아닌 것.
//   기준 저장 줄 = note 가 "기준 저장"을 담은 그 사이트의 실행 기록(시작~끝) 사이에 처음 본 줄.

import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_BY_SOURCE, type OverseasSource } from "../_adapters/overseas/common";
import { OVERSEAS_COUNTRIES, type OverseasCountry, type OverseasSort } from "../_components/view";
import { DOC_KIND_NONE_KEY, docKindInfo } from "./overseas-doc-kinds";
import { OVERSEAS_RUN_PREFIX } from "./failure-streak";
import { OVERSEAS_TABLE } from "./overseas-check";
import { PAGE_SIZE, periodRange } from "./screen-data";
import type { Period } from "../_components/view";

export const OVERSEAS_NEW_DAYS = 7;

export type OverseasRow = {
  id: number;
  source: OverseasSource;
  country: string;
  countryKo: string;
  siteKo: string;
  title: string;
  titleKo: string | null; // 한국어 번역 제목(AI 자동 번역, 없으면 null)
  docType: string;
  docNumber: string | null; // doc_type 에 함께 든 문서 번호(오스트리아 관보 번호, 스웨덴 SFS 번호, 베트남 문서 번호)
  kindLabel: string; // 종류 화면 글자 "성령 (MinisterialOrdinance)"(overseas-doc-kinds.ts)
  issuer: string;
  publishedOn: string | null; // 공포일
  effectiveOn: string | null; // 시행일(사이트가 줄 때만)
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
  countryCounts: Record<string, number>; // 나라 코드 → 줄 수(종류·품목·기간 조건, 나라 거르기는 뺌)
  allCount: number; // 나라 거르기를 뺀 전체(나라 버튼 "전체")
  kindCounts: { kind: string; label: string; count: number }[]; // 문서 종류(한국어 이름으로 묶음, 주소 값 kind) → 줄 수(나라·품목·기간 조건)
  itemCounts: Record<number, number>; // 품목 번호 → 줄 수(나라·종류·기간 조건)
  lastCheckedAt: string | null; // 해외 실행이 가장 최근에 끝난 시각
  auAccessedOn: string | null; // 호주 자료를 마지막으로 받은 날(서울 날짜, CC BY 표기용)
};

type BaselineWindow = { from: number; to: number };

const SEOUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });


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
  opts: {
    countries: OverseasCountry[];
    docKind: string | null;
    items: number[];
    sort: OverseasSort;
    period: Period;
    from: string | null;
    to: string | null;
    page: number;
    today: string;
  },
): Promise<OverseasPage> {
  const range = periodRange(opts, opts.today);
  let q = db.from(OVERSEAS_TABLE).select("id, source, country, title, first_seen_at, published_on, effective_on, doc_type, item_nos").eq("is_active", true);
  if (range.since) q = q.gte("first_seen_at", range.since);
  if (range.until) q = q.lt("first_seen_at", range.until);
  const [runs, keysRes] = await Promise.all([loadOverseasRuns(db), q.limit(10_000)]);
  if (keysRes.error) throw new Error(`해외 문서 읽기 실패: ${keysRes.error.message}`);
  const keys = (keysRes.data ?? []).map((r) => ({
    id: Number(r.id),
    country: String(r.country),
    kindInfo: docKindInfo(String(r.source), String(r.doc_type ?? ""), String(r.title ?? "")),
    items: Array.isArray(r.item_nos) ? (r.item_nos as number[]).map(Number) : [],
    day: SEOUL_DAY.format(new Date(String(r.first_seen_at))),
    published: r.published_on ? String(r.published_on) : "",
    effective: r.effective_on ? String(r.effective_on) : "",
  }));
  type Key = (typeof keys)[number];
  const kindOf = (k: Key) => k.kindInfo.key;
  const byCountry = (k: Key) => opts.countries.length === 0 || opts.countries.includes(k.country as OverseasCountry);
  const byKind = (k: Key) => !opts.docKind || kindOf(k) === opts.docKind;
  const byItem = (k: Key) => opts.items.length === 0 || k.items.some((n) => opts.items.includes(n));

  // 건수: 그 칸의 거르기만 빼고 센다
  const countryCounts: Record<string, number> = {};
  let allCount = 0;
  for (const k of keys) {
    if (!byKind(k) || !byItem(k)) continue;
    countryCounts[k.country] = (countryCounts[k.country] ?? 0) + 1;
    allCount += 1;
  }
  // 메뉴는 한국어 이름으로 묶는다: "법률 (Act, Lag)". 이름 없는 종류는 원문, 종류 없음은 "종류 없음"
  const kindMap = new Map<string, { count: number; ko: string | null; raws: Set<string> }>();
  for (const k of keys) {
    if (!byCountry(k) || !byItem(k)) continue;
    const g = kindMap.get(kindOf(k)) ?? { count: 0, ko: k.kindInfo.ko, raws: new Set<string>() };
    g.count += 1;
    if (k.kindInfo.raw) g.raws.add(k.kindInfo.raw);
    kindMap.set(kindOf(k), g);
  }
  const kindCounts = [...kindMap.entries()]
    .map(([kind, g]) => ({
      kind,
      label: kind === DOC_KIND_NONE_KEY ? "종류 없음" : g.ko ? `${g.ko} (${[...g.raws].join(", ")})` : kind,
      count: g.count,
    }))
    .sort((a, b) => Number(a.kind === DOC_KIND_NONE_KEY) - Number(b.kind === DOC_KIND_NONE_KEY) || b.count - a.count || a.kind.localeCompare(b.kind));
  const itemCounts: Record<number, number> = {};
  for (const k of keys) if (byCountry(k) && byKind(k)) for (const n of new Set(k.items)) itemCounts[n] = (itemCounts[n] ?? 0) + 1;

  // 정렬: 값이 없는 줄("-")은 방향과 상관없이 뒤
  const dateCmp = (x: string, y: string, desc: boolean) =>
    !x || !y ? Number(!x) - Number(!y) : desc ? y.localeCompare(x) : x.localeCompare(y);
  const cmp: Record<OverseasSort, (a: Key, b: Key) => number> = {
    pub: (a, b) => dateCmp(a.published, b.published, true) || b.id - a.id,
    pub_old: (a, b) => dateCmp(a.published, b.published, false) || b.id - a.id,
    eff: (a, b) => dateCmp(a.effective, b.effective, true) || dateCmp(a.published, b.published, true) || b.id - a.id,
    eff_old: (a, b) => dateCmp(a.effective, b.effective, false) || dateCmp(a.published, b.published, true) || b.id - a.id,
  };
  const listed = keys.filter((k) => byCountry(k) && byKind(k) && byItem(k)).sort(cmp[opts.sort]);
  const total = listed.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(opts.page, pageCount);
  const pageIds = listed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((k) => k.id);
  const order = new Map(pageIds.map((id, i) => [id, i]));
  const { data: rawRows, error } = pageIds.length
    ? await db
        .from(OVERSEAS_TABLE)
        .select("id, source, country, title, title_ko, doc_type, issuer, published_on, effective_on, url, item_nos, first_seen_at")
        .in("id", pageIds)
    : { data: [], error: null };
  if (error) throw new Error(`해외 문서 읽기 실패: ${error.message}`);
  const data = [...(rawRows ?? [])].sort((a, b) => (order.get(Number(a.id)) ?? 0) - (order.get(Number(b.id)) ?? 0));
  const newSince = new Date(`${opts.today}T00:00:00+09:00`).getTime() - (OVERSEAS_NEW_DAYS - 1) * 86_400_000;
  const rows: OverseasRow[] = data.map((r) => {
    const source = String(r.source) as OverseasSource;
    const site = SITE_BY_SOURCE[source];
    const seen = new Date(String(r.first_seen_at)).getTime();
    const b = runs.baseline.get(source);
    const inBaseline = b ? seen >= b.from && seen <= b.to : false;
    const kind = docKindInfo(source, String(r.doc_type ?? ""), String(r.title ?? ""));
    return {
      id: Number(r.id),
      source,
      country: String(r.country),
      countryKo: site?.countryKo ?? String(r.country),
      siteKo: site?.siteKo ?? source,
      title: String(r.title),
      titleKo: r.title_ko ? String(r.title_ko) : null,
      docType: String(r.doc_type ?? ""),
      docNumber: kind.number,
      kindLabel: kind.label,
      issuer: String(r.issuer ?? ""),
      publishedOn: r.published_on ? String(r.published_on) : null,
      effectiveOn: r.effective_on ? String(r.effective_on) : null,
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
    kindCounts,
    itemCounts,
    lastCheckedAt: runs.lastCheckedAt,
    auAccessedOn: runs.auAccessedOn,
  };
}

/** 요약 카드 "새 해외 문서": 처음 본 날이 최근 7일(오늘 포함, 서울)이고 기준 저장 줄이 아닌 문서 수, 나라별(건수 많은 순 → 나라 버튼 순). */
export type OverseasSummary = { count: number; countries: { code: string; label: string; count: number }[] };

export async function loadOverseasSummary(db: SupabaseClient, today: string): Promise<OverseasSummary> {
  const since = new Date(new Date(`${today}T00:00:00+09:00`).getTime() - (OVERSEAS_NEW_DAYS - 1) * 86_400_000).toISOString();
  const [runs, res] = await Promise.all([
    loadOverseasRuns(db),
    db.from(OVERSEAS_TABLE).select("source, country, first_seen_at").eq("is_active", true).gte("first_seen_at", since).limit(10_000),
  ]);
  if (res.error) throw new Error(`해외 문서 읽기 실패: ${res.error.message}`);
  const by = new Map<string, number>();
  for (const r of res.data ?? []) {
    const seen = new Date(String(r.first_seen_at)).getTime();
    const b = runs.baseline.get(String(r.source));
    if (b && seen >= b.from && seen <= b.to) continue; // 기준 저장 줄은 새 문서가 아니다
    by.set(String(r.country), (by.get(String(r.country)) ?? 0) + 1);
  }
  const order = Object.keys(OVERSEAS_COUNTRIES);
  const countries = [...by.entries()]
    .map(([code, count]) => ({ code, label: OVERSEAS_COUNTRIES[code as OverseasCountry] ?? code, count }))
    .sort((a, b) => b.count - a.count || order.indexOf(a.code) - order.indexOf(b.code));
  return { count: countries.reduce((n, c) => n + c.count, 0), countries };
}
