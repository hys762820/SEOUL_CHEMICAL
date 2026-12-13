// 영국 HSE(hse.gov.uk) 화학물질 목록 화면 4개 갱신 감시(2026-12-10, 99단계). 06:30 해외 확인이 사이트들과 동시에 부른다(하루 4번, 2.5초 간격).
//
// 목록: GB MCL List · UK REACH Candidate List · UK REACH Authorisation List · UK REACH Restrictions. uk-leg(GB CLP 개정 규정)·uk-govuk(gov.uk 문서)에는
// 목록 자체의 갱신이 들어오지 않아 따로 본다. 목록 파일(엑셀)은 robots.txt(/*.xls)에 걸려 받지 않는다 → 화면 글자로만 바뀜을 안다.
// 바뀜 판단(담당자 결정): ① 꼬리말 "Updated" 날짜가 바뀜, 또는 ② 본문(#page-contents) 글자(공백·줄바꿈을 하나로 정리)의 지문이 바뀜.
//   바뀐 날만 목록마다 "영국 화학물질 목록 갱신: <목록 이름>" 한 줄. 날짜만 바뀌고 지문이 그대로면 상세에 "화면 수정일만 바뀜, 바뀐 내용은 원문에서 확인".
//   본문 글이 바뀌면 새로 생긴 글·빠진 글(문장)을 상세에. 본문에 우리 품목 영어 이름·CAS 가 새로 나오면 그 품목, 없으면 "화학물질 전반".
// 첫 실행: 지금 날짜·지문만 기억(줄 없음). 운영 1회 --baseline: 꼬리말 날짜가 올해인 목록만 "기준 등록" 줄(알림 없음).
// 상태: 실행 기록 note "STATE:" 뒤 JSON(목록마다 날짜·지문·본문 글·품목). STATE 있는 가장 최근 기록(성공·실패 상관없이, 못 받은 목록은 지난 값을 이어 씀).
// 같은 줄은 열쇠 uk-hse:<목록>@<꼬리말 날짜>:<지문> 으로 한 번만.

import { FOUND_DATE } from "./overseas-dates";
import type { SupabaseClient } from "@supabase/supabase-js";
import { seoulDaysAgo, timeLimitText } from "../_adapters/overseas/common";
import { HSE_LISTS, hseUrl, type HseListKey, type HsePage } from "../_adapters/overseas/uk-hse/parse";
import { HseStopError } from "../_adapters/overseas/uk-hse/real";
import type { HseAdapter } from "../_adapters/overseas/uk-hse/types";
import type { ListItem } from "./item-list";
import { fingerprint } from "./jp-maff";
import { itemOverseasTerms } from "./overseas-names";
import { loadLatestStateNote } from "./tw-trade";
import { UK_HSE_ALL_CHEM, UK_HSE_DATE_ONLY, UK_HSE_KIND, UK_HSE_LABEL, UK_HSE_RUN_SOURCE, UK_HSE_SITE_KO, UK_HSE_SOURCE } from "./uk-hse-view";

export { UK_HSE_SOURCE, UK_HSE_SITE_KO, UK_HSE_RUN_SOURCE } from "./uk-hse-view";
const TABLE_DOCS = "regulation_overseas_docs";

// ---------- 품목 맞추기 ----------

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
/** 본문 글자에 나오는 우리 품목(영어 이름 단어 단위·CAS). 품목 번호에 고정하지 않아 추가 품목도 같은 규칙 */
export function hseItemHits(text: string, items: readonly ListItem[]): { no: number; terms: string[] }[] {
  const out: { no: number; terms: string[] }[] = [];
  for (const it of items) {
    const terms = [...itemOverseasTerms(it, "en"), ...(it.cas ? [String(it.cas)] : [])].filter((t) => t.trim().length >= 3);
    const hit = terms.filter((t) => new RegExp(`(?<![\\p{L}\\p{N}-])${esc(t.trim())}(?![\\p{L}\\p{N}-])`, "iu").test(text));
    if (hit.length) out.push({ no: it.no, terms: hit });
  }
  return out;
}

const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

// ---------- 상태 ----------

/** 목록 하나의 상태: 꼬리말 날짜, 본문 글자 지문, 글 덩이(다음번 비교용), 본문에 나온 우리 품목 */
export type HseListState = { date: string | null; fp: string; blocks: string[]; items: number[] };
export type HseState = Partial<Record<HseListKey, HseListState>>;
const STATE_MARK = " | STATE:";
export function hseStateFromNote(note: string | null | undefined): HseState | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as HseState) : null;
  } catch {
    return null;
  }
}
export const hseNoteWithState = (text: string, s: HseState) => `${text}${STATE_MARK}${JSON.stringify(s)}`;
export const hseListState = (p: HsePage, items: readonly ListItem[]): HseListState => ({
  date: p.footerDate,
  fp: fingerprint(p.text),
  blocks: p.blocks,
  items: hseItemHits(p.text, items).map((h) => h.no),
});
export const hseKey = (key: HseListKey, s: Pick<HseListState, "date" | "fp">) => `uk-hse:${key}@${s.date ?? "-"}:${s.fp}`;

// ---------- 계획 ----------

export type HseDocRow = {
  source: string;
  country: "GB";
  doc_key: string;
  title: string;
  title_ko: string;
  doc_type: string;
  issuer: string;
  published_on: string;
  date_basis?: string | null;
  effective_on: null;
  url: string;
  item_nos: number[];
  matched_terms: string[];
  summary: string;
  first_seen_at: string;
  last_seen_at: string;
};
export type HsePlan = { baseline: boolean; docs: HseDocRow[]; lists: { key: HseListKey; name: string; date: string | null; status: string }[]; state: HseState };

/**
 * 계획(순수). pages: 이번에 받은 화면(실패면 Error). prev: 지난 상태(없으면 첫 실행 → 기억만).
 * baseline(--baseline): 꼬리말 날짜가 올해(서울)인 목록만 기준 등록 줄, 나머지는 기억만.
 */
export function planHse(opts: {
  pages: ReadonlyMap<HseListKey, HsePage | Error>;
  prev: HseState | null;
  items: readonly ListItem[];
  known: ReadonlySet<string>;
  baseline: boolean;
  now: string;
}): HsePlan {
  const today = seoulDaysAgo(0, new Date(opts.now));
  const year = today.slice(0, 4);
  const nameOf = new Map(opts.items.map((i) => [i.no, i.nameKo]));
  const plan: HsePlan = { baseline: opts.baseline, docs: [], lists: [], state: {} };
  for (const l of HSE_LISTS) {
    const page = opts.pages.get(l.key);
    const before = opts.prev?.[l.key];
    const name = `${l.nameEn}(${l.nameKo})`;
    if (!page || page instanceof Error) {
      if (before) plan.state[l.key] = before; // 못 받은 목록은 지난 값을 이어 쓴다(다음 날 다시)
      plan.lists.push({ key: l.key, name, date: before?.date ?? null, status: `받지 못함${page instanceof Error ? `: ${page.message.slice(0, 120)}` : ""}` });
      continue;
    }
    const now = hseListState(page, opts.items);
    plan.state[l.key] = now;
    const dateChanged = Boolean(before) && before!.date !== now.date;
    const textChanged = Boolean(before) && before!.fp !== now.fp;
    const make = opts.baseline ? Boolean(now.date?.startsWith(year)) : dateChanged || textChanged;
    const status = opts.baseline
      ? make
        ? `기준 등록 줄(화면 수정일 ${now.date})`
        : `기억만(화면 수정일 ${now.date ?? "없음"}, 올해 아님)`
      : !before
        ? "처음 기억(줄 없음)"
        : make
          ? textChanged
            ? "본문 바뀜"
            : "화면 수정일만 바뀜"
          : "그대로";
    plan.lists.push({ key: l.key, name, date: now.date, status });
    if (!make) continue;
    const key = hseKey(l.key, now);
    if (opts.known.has(key)) continue;
    // 관련 품목: 기준 등록은 지금 본문에 나오는 품목, 매일은 지난번에 없던 품목만
    const hits = hseItemHits(page.text, opts.items).filter((h) => opts.baseline || !(before?.items ?? []).includes(h.no));
    const itemNos = hits.map((h) => h.no);
    const old = new Set(before?.blocks ?? []);
    const cur = now.blocks;
    const added = opts.baseline ? [] : cur.filter((s) => !old.has(s));
    const removed = opts.baseline ? [] : [...old].filter((s) => !cur.includes(s));
    const thisYear = opts.baseline ? cur.filter((s) => s.includes(year)) : [];
    const changed: string[] = opts.baseline
      ? [`기준 등록: 올해 화면 수정일(${now.date})이 있어 남김, 바뀐 내용은 원문에서 확인`, ...thisYear.slice(0, 2).map((s) => `올해 날짜가 든 글: ${clip(s)}`)]
      : textChanged
        ? [
            ...added.slice(0, 3).map((s) => `새로 생긴 글: ${clip(s)}`),
            ...(added.length > 3 ? [`새로 생긴 글 ${added.length - 3}개 더(원문에서 확인)`] : []),
            ...removed.slice(0, 2).map((s) => `빠진 글: ${clip(s)}`),
            ...(added.length || removed.length ? [] : ["본문 글이 바뀜, 바뀐 내용은 원문에서 확인"]),
          ]
        : [UK_HSE_DATE_ONLY];
    const title = `${UK_HSE_KIND}: ${l.nameEn}`;
    const published = now.date && (opts.baseline || dateChanged) ? now.date : today;
    plan.docs.push({
      source: UK_HSE_SOURCE,
      country: "GB",
      doc_key: key,
      title,
      title_ko: title, // 이미 한국어 제목이라 번역하지 않는다(번역은 title_ko 가 빈 줄만)
      doc_type: UK_HSE_KIND,
      issuer: "Health and Safety Executive",
      published_on: published,
      date_basis: now.date && published === now.date ? "화면 수정일" : FOUND_DATE,
      effective_on: null,
      url: hseUrl(l),
      item_nos: itemNos,
      matched_terms: [l.nameEn, ...(itemNos.length ? [...new Set(hits.flatMap((h) => h.terms))] : [UK_HSE_ALL_CHEM]), ...(opts.baseline ? [UK_HSE_LABEL.baseline] : [])],
      summary: [
        `목록: ${name}`,
        `화면 수정일: ${now.date ?? "표시 없음"}${dateChanged && before?.date ? ` (지난번 ${before.date})` : ""}`,
        ...(page.bodyDates.length ? [`본문 날짜: ${page.bodyDates.map((d) => `${d.label} ${d.value}`).join(" · ")}`] : []),
        ...changed,
        ...(itemNos.length ? [`본문에 나온 우리 품목: ${itemNos.map((n) => nameOf.get(n) ?? `${n}번`).join(", ")}`] : []),
        ...(page.docs.length ? [`목록 파일: ${page.docs.join(", ")} (원문 화면에서 받으세요)`] : []),
      ].join("\n"),
      first_seen_at: opts.baseline && now.date ? new Date(`${now.date}T09:00:00+09:00`).toISOString() : opts.now,
      last_seen_at: opts.now,
    });
  }
  return plan;
}

// ---------- 읽기·저장·실행 ----------

async function loadKnownKeys(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", UK_HSE_SOURCE).limit(5000);
  if (error) throw new Error(`HSE 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}

export type HseRunResult = { skipped: string | null; calls: number; seconds: number; plan: HsePlan | null; errors: string[] };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 한 번 실행: 목록 화면 4번 → 계획 → (dry-run 이 아니면) 저장 + 상태를 실행 기록에. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀 */
export async function runHseCheck(opts: {
  db: SupabaseClient;
  adapter: HseAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  /** 운영 1회용(run-uk-hse.mjs --baseline): 꼬리말 날짜가 올해인 목록만 "기준 등록" 줄(알림 없음) + 지금 상태 기억 */
  baseline?: boolean;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<HseRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: HseRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  try {
    const [stored, known] = await Promise.all([loadLatestStateNote(opts.db, UK_HSE_RUN_SOURCE), loadKnownKeys(opts.db)]);
    const prev = hseStateFromNote(stored[0]?.note);
    const pages = new Map<HseListKey, HsePage | Error>();
    for (const l of HSE_LISTS) {
      try {
        pages.set(l.key, await opts.adapter.page(l.key));
      } catch (e) {
        pages.set(l.key, e instanceof Error ? e : new Error(String(e)));
        result.errors.push(`${l.nameEn}: ${errText(e)}`);
        if (e instanceof HseStopError) break; // 막혔으면 오늘은 더 묻지 않는다
      }
    }
    result.plan = planHse({ pages, prev, items: opts.items, known, baseline: Boolean(opts.baseline), now });
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun && result.plan.docs.length) {
      const { error } = await opts.db.from(TABLE_DOCS).insert(result.plan.docs);
      if (error) {
        if (/source_check|violates check constraint/i.test(error.message)) {
          result.skipped = `출처 제약에 uk-hse 가 없음(migration 전): ${error.message}`;
          opts.log(`${UK_HSE_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw new Error(`HSE 줄 저장 실패: ${error.message}`);
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const text = p
    ? `${p.baseline ? "기준 등록" : "매일"}, 요청 ${result.calls}번, ${result.seconds}초, ${p.lists.map((x) => `${x.key} ${x.date ?? "-"} ${x.status}`).join(" / ")}, 새 줄 ${p.docs.length}`
    : `요청 ${result.calls}번, 계획 없음`;
  // 상태: 계획이 있으면 이번 상태(못 받은 목록은 지난 값), 없으면 남기지 않음(다음 날 지난 상태로 다시)
  const note = p && Object.keys(p.state).length && !late ? hseNoteWithState(text, p.state) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${UK_HSE_SITE_KO} [${UK_HSE_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
