// 베트남 국가 법률 데이터베이스(vbpl.vn) 보조 확인(2026-12-10, 12단계): 이미 저장한 베트남 문서(vn-vanban·vn-congbao)의 효력 상태·시행일 변화.
// 새 문서의 기준은 그대로 전자관보(vn-congbao)다. 지방 문서(사이트맵 3·4)는 보지 않는다. /api/·/Pages/ 는 쓰지 않는다(어댑터가 막음).
//
// 짝짓기: 우리 문서 번호 ↔ 중앙 사이트맵 slug 가 "<종류>-(so-)<번호>-" 로 시작하는 주소(slugIsDoc). 한 번 짝지으면 주소를 기억한다
//   (사이트맵은 최근에 고친 중앙 문서 1만 건뿐이라 오래 안 고친 문서는 빠진다 → 빠져도 주 1회 상세를 연다).
//   못 짝지은 문서는 매일 사이트맵과 다시 맞춰 보고, 나타나면 그때 짝짓는다.
// 매일: 사이트맵(색인 1 + 중앙 2) + 상세(새로 짝지은 문서, lastmod 가 바뀐 문서, 아직 한 번도 확인하지 않은 문서).
// 주 1회(서울 일요일, VBPL_WEEKLY_DAY): 짝지은 문서 전체 상세(lastmod 가 효력 변화를 놓칠 수 있어서).
// 알림(해외 문서 줄, source vn-vbpl):
//   - 효력 상태가 Hết hiệu lực(전부·일부)·Ngưng hiệu lực(전부·일부)·Không còn phù hợp 로 바뀔 때만 "효력 상태 바뀜" 줄.
//     그 밖의 변화(빈칸 → Còn hiệu lực, Chưa có hiệu lực → Còn hiệu lực 등)는 알림 없이 짝 표의 기록(status_log)에만.
//   - 우리 제목과 같은 통합본(VBHN, slug 기준)이 중앙 사이트맵에 새로 나타나면 "통합본 생김" 줄(우리 문서 하나당 한 번).
//   - 시행일: 우리 시행일이 비어 있고 vbpl 에 있으면 조용히 채운다(기존 시행일은 덮어쓰지 않음, 알림 없음).
// 기준: 짝 표가 비어 있는 첫 실행, 또는 그 문서를 처음 보는 날(짝 표에 줄이 없음)·처음 상세를 읽는 날은 기준만 저장하고 알림을 만들지 않는다.
// 효력 종료일·개정/대체 문서는 상세 HTML 에 없어(/api/ 로만 채워짐) 다루지 않는다.

import { FOUND_DATE } from "./overseas-dates";
import type { SupabaseClient } from "@supabase/supabase-js";
import { seoulDaysAgo, timeLimitText } from "../_adapters/overseas/common";
import { docNoSlug, sameDocNo, slugIsDoc, vbhnMatches, vbhnOfSlug, type SitemapEntry, type VbplDoc } from "../_adapters/overseas/vn-vbpl/parse";
import { VbplStopError } from "../_adapters/overseas/vn-vbpl/real";
import type { VbplAdapter } from "../_adapters/overseas/vn-vbpl/types";
import { congbaoNumberOf } from "./vn-congbao";
import { VBPL_KIND, VBPL_SITE_KO, vbplStatusAlerts, vbplStatusText } from "./vn-vbpl-view";

export const VBPL_SOURCE = "vn-vbpl";
export const VBPL_LINKS_TABLE = "regulation_vbpl_links";
/** 실행 기록 출처(failure-streak.ts 의 해외 접두어 + vn-vbpl). 3일 연속 실패면 화면 팝업·메일 */
export const VBPL_RUN_SOURCE = "regulation-overseas-vn-vbpl";
export { VBPL_SITE_KO, VBPL_KIND, VBPL_ALERT_STATUSES, VBPL_STATUS_NONE, vbplStatusText, vbplStatusAlerts } from "./vn-vbpl-view";
/**
 * 주 1회 전체 상세 확인 요일(서울, 0 = 일요일). 해외 출처는 모두 매일 06:30 에 돌지만, 새 문서가 가장 적은 날이 일요일이다:
 * 서울 일요일 06:30 은 베트남·인도·EU 토요일 밤, 미국 토요일 오후라 그 전 24시간에 관보·법령 게시가 거의 없어
 * 새 문서 상세·부속표·제목 번역 요청이 가장 적다(평일 다음 날 아침과 달리).
 */
export const VBPL_WEEKLY_DAY = 0;
const TABLE_DOCS = "regulation_overseas_docs";


export type VbplOurDoc = {
  id: number;
  source: "vn-vanban" | "vn-congbao";
  docKey: string;
  docNo: string;
  title: string;
  effectiveOn: string | null;
  itemNos: number[];
  matchedTerms: string[];
};
export type VbplLogEntry = { at: string; field: "effStatus" | "effFrom"; from: string | null; to: string | null; alerted: boolean };
export type VbplLinkRow = {
  id?: number;
  doc_source: "vn-vanban" | "vn-congbao";
  doc_key: string;
  doc_no: string;
  vbpl_url: string | null;
  vbpl_id: string | null;
  eff_status: string | null;
  eff_status_code: string | null;
  eff_from: string | null;
  vbpl_updated_at: string | null;
  sitemap_lastmod: string | null;
  detail_checked_at: string | null;
  status_log: VbplLogEntry[];
  vbhn_url: string | null;
  vbhn_no: string | null;
  vbhn_seen_at: string | null;
  first_seen_at: string;
  last_seen_at: string;
};
export type VbplPick = { docKey: string; url: string; why: "새 짝" | "lastmod 바뀜" | "처음 확인" | "주 1회"; entry: SitemapEntry | null; newPair: boolean };
export type VbplPlan = {
  links: VbplLinkRow[]; // 넣거나 고칠 짝 표 줄(id 가 있으면 고침)
  alerts: Record<string, unknown>[]; // 해외 문서 줄(source vn-vbpl)
  fills: { id: number; docNo: string; effectiveOn: string }[]; // 우리 줄의 빈 시행일 채움
  quiet: { docNo: string; field: string; from: string | null; to: string | null }[]; // 알림 없이 기록만
  problems: { docNo: string; why: string }[];
  counts: { docs: number; matched: number; newPairs: number; unmatched: number; details: number; vbhnBaseline: number; vbhnNew: number };
};

const keyOf = (source: string, docKey: string) => `${source}|${docKey}`;

/** 우리 줄 → 문서 번호(vn-vanban 은 doc_type 그대로, 전자관보는 "번호 · 종류" 의 번호) */
export function ourDocNo(source: string, docType: string): string {
  return (source === "vn-congbao" ? congbaoNumberOf(docType) : docType).trim();
}

/** 사이트맵에서 이 문서 번호의 상세 주소(여럿이면 lastmod 가 가장 최근인 것). 없으면 null */
export function findSitemapEntry(sitemap: readonly SitemapEntry[], docNo: string): SitemapEntry | null {
  const hits = sitemap.filter((e) => slugIsDoc(e.slug, docNo));
  return hits.sort((a, b) => String(b.lastmod ?? "").localeCompare(String(a.lastmod ?? "")))[0] ?? null;
}

/** 상세를 열 문서 고르기(순수). sitemap 이 null 이면(받지 못함) 짝지은 문서의 주 1회 확인만 */
export function pickVbplDetails(opts: {
  docs: readonly VbplOurDoc[];
  links: ReadonlyMap<string, VbplLinkRow>;
  sitemap: readonly SitemapEntry[] | null;
  weekly: boolean;
}): VbplPick[] {
  const byId = new Map((opts.sitemap ?? []).map((e) => [e.id, e]));
  const out: VbplPick[] = [];
  for (const d of opts.docs) {
    const link = opts.links.get(keyOf(d.source, d.docKey));
    if (link?.vbpl_url) {
      const entry = link.vbpl_id ? (byId.get(link.vbpl_id) ?? null) : null;
      const why: VbplPick["why"] | null = opts.weekly
        ? "주 1회"
        : !link.detail_checked_at
          ? "처음 확인"
          : entry?.lastmod && entry.lastmod !== link.sitemap_lastmod
            ? "lastmod 바뀜"
            : null;
      if (why) out.push({ docKey: d.docKey, url: link.vbpl_url, why, entry, newPair: false });
      continue;
    }
    if (!opts.sitemap) continue;
    const entry = findSitemapEntry(opts.sitemap, d.docNo);
    if (entry) out.push({ docKey: d.docKey, url: entry.url, why: "새 짝", entry, newPair: true });
  }
  return out;
}

const vnDay = (iso: string | null, fallback: string) =>
  iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso)) : fallback;
const tag = (s: string | null) => docNoSlug(s ?? "none") || "none";

/** 짝 표·알림 줄·시행일 채움 계획(순수) */
export function planVbpl(opts: {
  docs: readonly VbplOurDoc[];
  links: ReadonlyMap<string, VbplLinkRow>;
  sitemap: readonly SitemapEntry[] | null;
  picks: readonly VbplPick[];
  details: ReadonlyMap<string, VbplDoc | null | Error>;
  now: string;
}): VbplPlan {
  const { docs, links, sitemap, picks, details, now } = opts;
  const firstRun = links.size === 0;
  const today = seoulDaysAgo(0, new Date(now));
  const pickOf = new Map(picks.map((p) => [p.docKey, p]));
  const plan: VbplPlan = { links: [], alerts: [], fills: [], quiet: [], problems: [], counts: { docs: docs.length, matched: 0, newPairs: 0, unmatched: 0, details: 0, vbhnBaseline: 0, vbhnNew: 0 } };
  const vbhns = (sitemap ?? []).filter((e) => vbhnOfSlug(e.slug));
  for (const d of docs) {
    const prev = links.get(keyOf(d.source, d.docKey)) ?? null;
    const row: VbplLinkRow = prev
      ? { ...prev, status_log: [...prev.status_log] }
      : {
          doc_source: d.source,
          doc_key: d.docKey,
          doc_no: d.docNo,
          vbpl_url: null,
          vbpl_id: null,
          eff_status: null,
          eff_status_code: null,
          eff_from: null,
          vbpl_updated_at: null,
          sitemap_lastmod: null,
          detail_checked_at: null,
          status_log: [],
          vbhn_url: null,
          vbhn_no: null,
          vbhn_seen_at: null,
          first_seen_at: now,
          last_seen_at: now,
        };
    let changed = !prev;
    const base = { source: VBPL_SOURCE, country: "VN", title: `${d.docNo} ${d.title}`, issuer: "", effective_on: null, item_nos: d.itemNos, first_seen_at: now, last_seen_at: now };
    const pick = pickOf.get(d.docKey);
    if (pick) {
      const got = details.get(pick.url);
      if (got instanceof Error) plan.problems.push({ docNo: d.docNo, why: `상세 요청 실패: ${got.message.slice(0, 120)}` });
      else if (!got) plan.problems.push({ docNo: d.docNo, why: "상세 화면에서 문서 자료(initialDoc)를 읽지 못함" });
      else if (!sameDocNo(got.docNum, d.docNo)) plan.problems.push({ docNo: d.docNo, why: `vbpl 문서 번호가 다름(${got.docNum}) → 짝짓지 않음` });
      else {
        plan.counts.details += 1;
        if (pick.newPair) {
          row.vbpl_url = pick.url;
          row.vbpl_id = pick.entry?.id ?? null;
          plan.counts.newPairs += 1;
        }
        const checkedBefore = Boolean(prev?.detail_checked_at) && !pick.newPair;
        if (checkedBefore && (prev?.eff_status ?? null) !== got.effStatus) {
          const alert = !firstRun && vbplStatusAlerts(got.effStatus);
          row.status_log.push({ at: now, field: "effStatus", from: prev?.eff_status ?? null, to: got.effStatus, alerted: alert });
          if (alert)
            plan.alerts.push({
              ...base,
              doc_key: `status:${tag(d.docNo)}@${tag(got.effStatus)}@${today}`,
              doc_type: VBPL_KIND.status,
              published_on: vnDay(got.updatedAt, today),
              date_basis: got.updatedAt ? "화면 수정일" : FOUND_DATE,
              url: row.vbpl_url,
              matched_terms: [...d.matchedTerms, `효력: ${vbplStatusText(prev?.eff_status ?? null)} → ${vbplStatusText(got.effStatus)}`],
            });
          else plan.quiet.push({ docNo: d.docNo, field: "효력 상태", from: prev?.eff_status ?? null, to: got.effStatus });
        }
        if (checkedBefore && (prev?.eff_from ?? null) !== got.effFrom) {
          row.status_log.push({ at: now, field: "effFrom", from: prev?.eff_from ?? null, to: got.effFrom, alerted: false });
          plan.quiet.push({ docNo: d.docNo, field: "시행일", from: prev?.eff_from ?? null, to: got.effFrom });
        }
        if (!d.effectiveOn && got.effFrom) plan.fills.push({ id: d.id, docNo: d.docNo, effectiveOn: got.effFrom });
        row.eff_status = got.effStatus;
        row.eff_status_code = got.effStatusCode;
        row.eff_from = got.effFrom;
        row.vbpl_updated_at = got.updatedAt;
        row.detail_checked_at = now;
        row.sitemap_lastmod = pick.entry?.lastmod ?? row.sitemap_lastmod;
        changed = true;
      }
    }
    if (row.vbpl_url) plan.counts.matched += 1;
    else plan.counts.unmatched += 1;
    // 통합본(VBHN): 우리 제목과 같은 통합본이 새로 나타나면 한 번
    if (!row.vbhn_url && sitemap) {
      const v = vbhns.find((e) => vbhnMatches(e.slug, d.docNo, d.title));
      if (v) {
        const no = vbhnOfSlug(v.slug)?.no ?? null;
        row.vbhn_url = v.url;
        row.vbhn_no = no;
        row.vbhn_seen_at = now;
        changed = true;
        if (firstRun || !prev) plan.counts.vbhnBaseline += 1;
        else {
          plan.counts.vbhnNew += 1;
          plan.alerts.push({
            ...base,
            doc_key: `vbhn:${tag(d.docNo)}`,
            doc_type: VBPL_KIND.vbhn,
            published_on: v.lastmod ?? today,
            date_basis: v.lastmod ? "화면 수정일" : FOUND_DATE,
            url: v.url,
            matched_terms: [...d.matchedTerms, `통합본 ${no ?? ""}(개정됐을 수 있음, 원문 확인)`],
          });
        }
      }
    }
    if (changed) plan.links.push({ ...row, last_seen_at: now });
  }
  return plan;
}

/** 켜진 베트남 문서(vn-vanban·vn-congbao). 같은 번호가 둘 다 있으면 vn-vanban 만(화면도 한 줄로 보인다) */
export async function loadVbplOurDocs(db: SupabaseClient): Promise<VbplOurDoc[]> {
  const { data, error } = await db
    .from(TABLE_DOCS)
    .select("id, source, doc_key, doc_type, title, effective_on, item_nos, matched_terms")
    .in("source", ["vn-vanban", "vn-congbao"])
    .eq("is_active", true)
    .limit(2000);
  if (error) throw new Error(`베트남 문서 읽기 실패: ${error.message}`);
  const docs: VbplOurDoc[] = (data ?? [])
    .map((r) => ({
      id: Number(r.id),
      source: String(r.source) as VbplOurDoc["source"],
      docKey: String(r.doc_key),
      docNo: ourDocNo(String(r.source), String(r.doc_type ?? "")),
      title: String(r.title ?? ""),
      effectiveOn: r.effective_on ? String(r.effective_on).slice(0, 10) : null,
      itemNos: Array.isArray(r.item_nos) ? (r.item_nos as number[]).map(Number) : [],
      matchedTerms: Array.isArray(r.matched_terms) ? (r.matched_terms as unknown[]).map(String) : [],
    }))
    .filter((d) => d.docNo && d.docNo !== "-");
  const vanban = new Set(docs.filter((d) => d.source === "vn-vanban").map((d) => docNoSlug(d.docNo)));
  return docs.filter((d) => d.source === "vn-vanban" || !vanban.has(docNoSlug(d.docNo)));
}

/** 짝 표 읽기. 표가 없으면(migration 전) note 를 돌려준다 */
export async function loadVbplLinks(db: SupabaseClient): Promise<{ rows: Map<string, VbplLinkRow>; note: string | null }> {
  const { data, error } = await db.from(VBPL_LINKS_TABLE).select("*").limit(5000);
  if (error) return { rows: new Map(), note: `짝 표(${VBPL_LINKS_TABLE})를 읽지 못함(migration 전일 수 있음): ${error.message}` };
  return {
    rows: new Map(
      (data ?? []).map((r) => [
        keyOf(String(r.doc_source), String(r.doc_key)),
        { ...(r as unknown as VbplLinkRow), status_log: Array.isArray(r.status_log) ? (r.status_log as VbplLogEntry[]) : [] },
      ]),
    ),
    note: null,
  };
}

/** 계획 저장(짝 표 → 알림 줄 → 빈 시행일). 알림 줄은 같은 doc_key 가 있으면 넣지 않는다 */
export async function saveVbplPlan(db: SupabaseClient, plan: VbplPlan): Promise<void> {
  for (const l of plan.links) {
    const { id, ...cols } = l;
    const res = id ? await db.from(VBPL_LINKS_TABLE).update(cols).eq("id", id) : await db.from(VBPL_LINKS_TABLE).insert(cols);
    if (res.error) throw new Error(`짝 표 저장 실패(${l.doc_no}): ${res.error.message}`);
  }
  if (plan.alerts.length) {
    const keys = plan.alerts.map((a) => String(a.doc_key));
    const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", VBPL_SOURCE).in("doc_key", keys);
    if (error) throw new Error(`알림 줄 읽기 실패: ${error.message}`);
    const have = new Set((data ?? []).map((r) => String(r.doc_key)));
    const rows = plan.alerts.filter((a) => !have.has(String(a.doc_key)));
    if (rows.length) {
      const { error: e2 } = await db.from(TABLE_DOCS).insert(rows);
      if (e2) throw new Error(`알림 줄 저장 실패: ${e2.message}`);
    }
  }
  for (const f of plan.fills) {
    // 기존 시행일은 덮어쓰지 않는다(비어 있는 줄만)
    const { error } = await db.from(TABLE_DOCS).update({ effective_on: f.effectiveOn }).eq("id", f.id).is("effective_on", null);
    if (error) throw new Error(`시행일 채우기 실패(${f.docNo}): ${error.message}`);
  }
}

export type VbplRunResult = {
  skipped: string | null;
  calls: number;
  seconds: number;
  weekly: boolean;
  plan: VbplPlan | null;
  picks: VbplPick[];
  sitemapCount: number | null;
  errors: string[];
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 오늘(서울)이 주 1회 전체 확인 요일인지 */
export function isVbplWeeklyDay(now = new Date()): boolean {
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", weekday: "short" }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(wd) === VBPL_WEEKLY_DAY;
}

/**
 * 한 번 실행: 짝 표·우리 문서 읽기 → 사이트맵 → 상세 → 계획 → (dry-run 이 아니면) 저장 + 실행 기록.
 * 짝 표가 없으면(migration 전) dry-run 은 빈 표(첫 실행)로 보고, 실제 실행은 요청 없이 건너뛴다(실행 기록도 남기지 않는다).
 */
export async function runVbplCheck(opts: {
  db: SupabaseClient;
  adapter: VbplAdapter;
  dryRun: boolean;
  weekly?: boolean;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<VbplRunResult> {
  const startedAt = opts.now ?? new Date();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const weekly = opts.weekly ?? isVbplWeeklyDay(startedAt);
  const result: VbplRunResult = { skipped: null, calls: 0, seconds: 0, weekly, plan: null, picks: [], sitemapCount: null, errors: [] };
  const links = await loadVbplLinks(opts.db);
  if (links.note) {
    if (!opts.dryRun) {
      result.skipped = links.note;
      opts.log(`${VBPL_SITE_KO}: 건너뜀 — ${links.note}`);
      return result;
    }
    opts.log(`${VBPL_SITE_KO}: ${links.note} → dry-run 은 빈 표(첫 실행)로 봅니다`);
  }
  let docs: VbplOurDoc[] = [];
  try {
    docs = await loadVbplOurDocs(opts.db);
    let sitemap: SitemapEntry[] | null = null;
    try {
      sitemap = await opts.adapter.centralSitemap();
      result.sitemapCount = sitemap.length;
    } catch (e) {
      const message = `사이트맵: ${errText(e)}`;
      // 중단 신호는 상세 조회·저장 없이 아래 공통 실패 기록으로 보낸다.
      if (e instanceof VbplStopError) throw new VbplStopError(message);
      result.errors.push(message);
    }
    result.picks = pickVbplDetails({ docs, links: links.rows, sitemap, weekly });
    const details = new Map<string, VbplDoc | null | Error>();
    for (const p of result.picks) {
      if (details.has(p.url)) continue;
      try {
        details.set(p.url, await opts.adapter.detail(p.url));
      } catch (e) {
        details.set(p.url, e instanceof Error ? e : new Error(String(e)));
        if (e instanceof VbplStopError) break; // 막혔으면 오늘은 더 묻지 않는다
      }
    }
    result.plan = planVbpl({ docs, links: links.rows, sitemap, picks: result.picks, details, now: startedAt.toISOString() });
    for (const p of result.plan.problems) if (/요청 실패/.test(p.why)) result.errors.push(`${p.docNo}: ${p.why}`);
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun) await saveVbplPlan(opts.db, result.plan);
  } catch (e) {
    result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const c = result.plan?.counts;
  const note =
    `${weekly ? "주 1회 전체" : "매일"}, 요청 ${result.calls}번, ${result.seconds}초, 사이트맵 ${result.sitemapCount ?? "실패"}줄, ` +
    (c
      ? `우리 문서 ${c.docs}건(짝 ${c.matched}·못 짝지음 ${c.unmatched}, 새 짝 ${c.newPairs}), 상세 ${c.details}건, 알림 ${result.plan!.alerts.length}줄, 시행일 채움 ${result.plan!.fills.length}건, 통합본 기준 ${c.vbhnBaseline}·새 ${c.vbhnNew}`
      : "계획 없음");
  if (!opts.dryRun && opts.record) await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: result.plan?.alerts.length ?? 0, note, startedAt });
  opts.log(`${VBPL_SITE_KO} [${VBPL_SOURCE}] ${note}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
