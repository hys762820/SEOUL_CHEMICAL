// 일본 농림수산성 비료 고시·통지 목록 감시(2026-12-10, 90단계). 06:30 해외 확인이 사이트들과 동시에 부른다(하루 1번).
//
// 목록 글자만 본다(PDF·HEAD 요청 없음, 담당자 결정): 새 줄, 번호·날짜·제목 바뀜, PDF 크기 글자 바뀜(같은 이름 PDF 를 바꿔 넣음), 줄 없어짐.
// 지금 상태(줄마다 번호·제목 지문·날짜·번호 글자·PDF 크기)는 실행 기록(collection_runs) note 의 "STATE:" 뒤 JSON 에 둔다(새 표 없음).
// 첫 실행(상태 없음)은 기준만 저장하고 줄을 만들지 않는다. 비료 고시·통지는 품목 이름이 없어도 남긴다(화학 원료 규격).
// 관련 품목 = 한국 「비료 공정규격 설정」 표(law-items.ts, 74단계) 품목 + 일본 비료 관련(JP_FERT_EXTRA, CAS 로 연결, 근거 "원문 확인 필요").

import { FOUND_DATE } from "./overseas-dates";
import type { SupabaseClient } from "@supabase/supabase-js";
import { seoulDaysAgo, timeLimitText } from "../_adapters/overseas/common";
import type { FertRow, MaffAdapter } from "../_adapters/overseas/jp-maff/types";
import type { ListItem } from "./item-list";
import { REGULATION_ITEMS } from "./items";
import { ruleTableItemNos } from "./law-items";
import { MAFF_PDF_NOTE, MAFF_SITE_KO, MAFF_SOURCE } from "./jp-maff-view";

export { MAFF_SOURCE, MAFF_SITE_KO } from "./jp-maff-view";
/** 실행 기록 출처(failure-streak.ts 의 해외 접두어 + jp-maff). 3일 연속 실패면 화면 팝업·메일 */
export const MAFF_RUN_SOURCE = "regulation-overseas-jp-maff";
const TABLE_DOCS = "regulation_overseas_docs";

/**
 * 일본 비료 관련으로만 더하는 품목(2026-12-10 담당자 결정, 한국 비료 표에는 없음). 품목 번호가 아니라 CAS 로 연결한다.
 * 근거: 원문 확인 필요(일본 공정규격 PDF 를 받지 않아 확인하지 않음).
 */
export const JP_FERT_EXTRA: readonly { cas: string; name: string; reason: string }[] = [
  { cas: "7757-79-1", name: "질산칼륨", reason: "일본 비료 관련(원문 확인 필요)" },
  { cas: "7722-76-1", name: "MAP(인산일암모늄)", reason: "일본 비료 관련(원문 확인 필요)" },
  { cas: "7783-28-0", name: "DAP(인산이암모늄)", reason: "일본 비료 관련(원문 확인 필요)" },
  { cas: "7778-77-0", name: "MKP(인산일칼륨)", reason: "일본 비료 관련(원문 확인 필요)" },
];

/** 비료 관련 품목 번호(지금 품목 목록에서 CAS 로 찾는다): 한국 비료 표 품목의 CAS + JP_FERT_EXTRA */
export function fertItemNos(items: readonly ListItem[]): number[] {
  const koCas = new Set(ruleTableItemNos("비료 공정규격 설정").map((no) => REGULATION_ITEMS.find((i) => i.no === no)?.cas).filter((c): c is string => Boolean(c)));
  const cas = new Set([...koCas, ...JP_FERT_EXTRA.map((x) => x.cas)]);
  return items.filter((i) => i.cas && cas.has(i.cas)).map((i) => i.no).sort((a, b) => a - b);
}

/** 제목 지문(상태를 짧게 두려고). 같은 글자면 같은 값 */
export function fingerprint(s: string): string {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
  return h.toString(36);
}

/** 줄 상태: [열쇠(구분|주소), 번호, 제목 지문, 날짜·번호 원문, PDF 크기] */
export type FertState = [string, string, string, string, string];
export const rowKey = (r: Pick<FertRow, "section" | "url">) => `${r.section}|${r.url}`;
export const stateOf = (r: FertRow): FertState => [rowKey(r), r.no, fingerprint(`${r.shortTitle}|${r.title}`), r.dateRaw, r.pdfSize];

const STATE_MARK = " | STATE:";
/** 실행 기록 note → 상태(없거나 읽지 못하면 null) */
export function stateFromNote(note: string | null | undefined): FertState[] | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    return Array.isArray(v) ? (v as FertState[]) : null;
  } catch {
    return null;
  }
}
export const noteWithState = (text: string, rows: readonly FertRow[]) => `${text}${STATE_MARK}${JSON.stringify(rows.map(stateOf))}`;

export type MaffDocRow = {
  source: string;
  country: "JP";
  doc_key: string;
  title: string;
  doc_type: string;
  issuer: string;
  published_on: string | null;
  date_basis?: string | null;
  effective_on: null;
  url: string;
  item_nos: number[];
  matched_terms: string[];
  summary: string;
  first_seen_at: string;
  last_seen_at: string;
};
export type MaffPlan = { baseline: boolean; docs: MaffDocRow[]; changes: { kind: string; title: string; what: string }[]; rows: number };

const isStandard = (r: Pick<FertRow, "shortTitle" | "title">) => /公定規格/.test(`${r.shortTitle}${r.title}`);
/** 문서 종류: 고시(공정규격이면 "비료 규격 고시")·통지 × 새로/개정/삭제 */
export function fertKind(r: Pick<FertRow, "section" | "shortTitle" | "title">, change: "new" | "change" | "gone"): string {
  const base = r.section === "通知" ? "비료 통지" : isStandard(r) ? "비료 규격 고시" : "비료 고시";
  return change === "new" ? base : change === "change" ? `${base} 개정` : `${base} 삭제`;
}

/** 계획(순수). prev 가 null 이면 첫 실행 = 기준만(줄 없음) */
export function planMaff(opts: {
  rows: readonly FertRow[];
  prev: readonly FertState[] | null;
  items: readonly ListItem[];
  egovRecent: readonly { title: string; url: string }[];
  now: string;
  /** 이미 저장한 줄 열쇠(있으면 같은 변경을 다시 넣지 않음) */
  known?: ReadonlySet<string>;
}): MaffPlan {
  const { rows, prev, now } = opts;
  const plan: MaffPlan = { baseline: prev == null, docs: [], changes: [], rows: rows.length };
  if (!prev) return plan;
  const today = seoulDaysAgo(0, new Date(now));
  const itemNos = fertItemNos(opts.items);
  const before = new Map(prev.map((s) => [s[0], s]));
  const seen = new Set<string>();
  const egovLines = opts.egovRecent.map((e) => `같은 무렵 e-Gov 개정: ${e.title} (${e.url})`);
  const add = (r: Pick<FertRow, "section" | "shortTitle" | "title" | "url" | "no" | "dateRaw" | "date" | "number" | "pdfSize">, change: "new" | "change" | "gone", what: string[]) => {
    const kind = fertKind(r, change);
    // 열쇠 = 줄 + 바뀐 뒤 상태의 지문(날짜가 아님): 실행 기록 저장이 실패해 다음 날 같은 변경을 다시 찾아도 같은 열쇠라 다시 넣지 않는다
    const key = `${r.section}:${r.url}@${change}@${fingerprint(JSON.stringify([r.no, r.shortTitle, r.title, r.dateRaw, r.pdfSize]))}`;
    if (opts.known?.has(key)) return;
    plan.changes.push({ kind, title: r.title, what: what.join(", ") });
    plan.docs.push({
      source: MAFF_SOURCE,
      country: "JP",
      doc_key: key,
      title: r.title || r.shortTitle,
      doc_type: kind,
      issuer: "農林水産省",
      published_on: change === "new" && r.date ? r.date : today,
      date_basis: change === "new" && r.date ? null : FOUND_DATE,
      effective_on: null,
      url: r.url,
      item_nos: itemNos,
      matched_terms: ["비료 고시·통지"],
      summary: [
        `구분: ${r.section}${r.no ? ` ${r.no}번` : ""}`,
        r.shortTitle ? `항목: ${r.shortTitle}` : "",
        r.dateRaw ? `처음 고시·통지: ${r.dateRaw}` : "",
        what.length ? `바뀐 것: ${what.join(", ")}` : "",
        change === "gone" ? "목록에서 빠졌습니다" : MAFF_PDF_NOTE,
        ...egovLines,
      ]
        .filter(Boolean)
        .join("\n"),
      first_seen_at: now,
      last_seen_at: now,
    });
  };
  const fresh: FertRow[] = [];
  for (const r of rows) {
    const s = stateOf(r);
    seen.add(s[0]);
    const b = before.get(s[0]);
    if (!b) {
      fresh.push(r);
      continue;
    }
    const what: string[] = [];
    if (b[1] !== s[1]) what.push(`번호 ${b[1]} → ${s[1]}`);
    if (b[3] !== s[3]) what.push(`날짜·번호 ${b[3]} → ${s[3]}`);
    if (b[2] !== s[2]) what.push("제목 바뀜");
    if (b[4] !== s[4]) what.push(`원문 PDF 크기 ${b[4] || "-"} → ${s[4] || "-"}`);
    if (what.length) add(r, "change", what);
  }
  const gone = prev.filter((s) => !seen.has(s[0]));
  for (const r of fresh) {
    // 주소만 바뀐 같은 줄(같은 구분·같은 제목 지문)은 새 줄이 아니라 개정
    const s = stateOf(r);
    const twin = gone.findIndex((g) => g[0].split("|")[0] === r.section && g[2] === s[2]);
    if (twin >= 0) {
      const g = gone.splice(twin, 1)[0];
      add(r, "change", [`원문 주소 바뀜`, ...(g[4] !== s[4] ? [`원문 PDF 크기 ${g[4] || "-"} → ${s[4] || "-"}`] : [])]);
    } else add(r, "new", []);
  }
  for (const g of gone) {
    const [section, url] = [g[0].split("|")[0] as FertRow["section"], g[0].slice(g[0].indexOf("|") + 1)];
    add({ section, url, no: g[1], shortTitle: "", title: url.split("/").pop() ?? url, dateRaw: g[3], date: null, number: "", pdfSize: g[4] }, "gone", []);
  }
  return plan;
}

/** 지난 성공 실행의 상태 */
/**
 * 지난 상태 = STATE 가 있는 가장 최근 "성공" 기록(순수). 실패한 날·STATE 가 없는 기록은 건너뛴다
 * (실패한 날이 끼어도 첫 실행처럼 기준만 다시 남기지 않고, 그 앞 성공한 날의 상태와 비교한다).
 */
export function latestState(records: readonly { success: boolean; note: string | null; started_at: string }[]): FertState[] | null {
  const ordered = [...records].sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
  for (const r of ordered) {
    if (!r.success) continue;
    const s = stateFromNote(r.note);
    if (s) return s;
  }
  return null;
}
async function loadPrevState(db: SupabaseClient): Promise<FertState[] | null> {
  const { data, error } = await db.from("collection_runs").select("success, note, started_at").eq("source", MAFF_RUN_SOURCE).order("started_at", { ascending: false }).limit(60);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  return latestState((data ?? []).map((r) => ({ success: Boolean(r.success), note: r.note == null ? null : String(r.note), started_at: String(r.started_at) })));
}
/** 이미 저장한 비료 고시 줄 열쇠(같은 변경을 두 번 넣지 않게) */
async function loadKnownKeys(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", MAFF_SOURCE).limit(5000);
  if (error) throw new Error(`비료 고시 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
/** 최근 7일 안에 새로 잡힌 e-Gov 비료 법령 줄(같은 무렵 개정이면 상세에 같이 적는다) */
async function loadEgovFert(db: SupabaseClient, now: string): Promise<{ title: string; url: string }[]> {
  const since = new Date(new Date(now).getTime() - 7 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "jp-egov").gte("first_seen_at", since).ilike("title", "%肥料%").limit(20);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title), url: String(r.url) }));
}

export class MaffMigrationMissingError extends Error {}

export type MaffRunResult = { skipped: string | null; calls: number; seconds: number; plan: MaffPlan | null; errors: string[] };

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/**
 * 한 번 실행: 목록 1번 → 지난 상태와 비교 → (dry-run 이 아니면) 바뀐 줄 저장 + 상태를 실행 기록에.
 * 출처 제약(migration 전)에 걸리면 저장하지 않고 실행 기록도 남기지 않는다(상태가 그대로라 다음에 다시 잡힌다).
 */
export async function runMaffCheck(opts: {
  db: SupabaseClient;
  adapter: MaffAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<MaffRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: MaffRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  let rows: FertRow[] = [];
  try {
    const [prev, egov, known] = await Promise.all([loadPrevState(opts.db), loadEgovFert(opts.db, now), loadKnownKeys(opts.db)]);
    rows = await opts.adapter.fertList();
    result.plan = planMaff({ rows, prev, items: opts.items, egovRecent: egov, now, known });
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun && result.plan.docs.length) {
      const { error } = await opts.db.from(TABLE_DOCS).insert(result.plan.docs);
      if (error) {
        if (/source_check|violates check constraint/i.test(error.message)) throw new MaffMigrationMissingError(`출처 제약에 jp-maff 가 없음(migration 전): ${error.message}`);
        throw new Error(`비료 고시 줄 저장 실패: ${error.message}`);
      }
    }
  } catch (e) {
    if (e instanceof MaffMigrationMissingError) {
      result.skipped = e.message;
      opts.log(`${MAFF_SITE_KO}: 건너뜀 — ${e.message}`);
    } else result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const text = p
    ? `${p.baseline ? "기준 등록" : "매일"}, 요청 ${result.calls}번, ${result.seconds}초, 목록 ${p.rows}줄(告示 ${rows.filter((r) => r.section === "告示").length}·通知 ${rows.filter((r) => r.section === "通知").length}), 바뀐 줄 ${p.docs.length}`
    : `요청 ${result.calls}번, 계획 없음`;
  // 상태는 성공했을 때만 남긴다(실패한 날의 목록을 기준으로 삼지 않게)
  const note = p && !result.errors.length ? noteWithState(text, rows) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${MAFF_SITE_KO} [${MAFF_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
