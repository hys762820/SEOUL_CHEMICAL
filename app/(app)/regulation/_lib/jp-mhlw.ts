// 일본 후생노동성 "직장 화학물질 대책" 新着 감시(2026-12-10, 91단계). 06:30 해외 확인이 사이트들과 동시에 부른다(하루 1번 + 새 줄 상세).
//
// 新着 줄에는 날짜가 없다 → 처음 보는 링크 주소의 줄만 새 줄(찾은 날). 지금 상태(줄 주소·제목 지문)는 실행 기록 note 의 "STATE:" 뒤 JSON(90단계 jp-maff 방식).
// 남기는 줄(제목으로, 담당자 결정): 대체화학명(代替化学名) → "대체화학명 지침" / 규칙(特化則·有機則·安衛令·安衛則 등) → "작업장 화학물질 규칙 개정" /
//   라벨·SDS(ラベル·ＳＤＳ·通知対象物·リスクアセスメント対象物 + 対象物質·通知対象物·見直し·追加·削除 가 같이 있을 때만) → "라벨·SDS 대상물질"(의견청취면 "… 의견 모집") /
//   제목에 우리 품목 일본어 이름 → 그 분류(없으면 "작업장 화학물질 안내"). 세미나·설명회·보조금·설문·상담 안내는 저장하지 않는다. PDF 링크 줄도 제목으로 분류(열지 않음).
// 첫 실행: 상태만 남기고, 남길 줄 중 연결 화면(HTML)에서 날짜를 읽은 줄만 "기준 등록"(알림 없음). 날짜를 모르는 줄(PDF)은 상태만.
// 같은 줄은 열쇠(링크 주소)로 한 번만. 지난 상태 = STATE 가 있는 가장 최근 성공 기록(jp-maff.ts latestState 와 같은 규칙).

import { FOUND_DATE } from "./overseas-dates";
import type { SupabaseClient } from "@supabase/supabase-js";
import { seoulDaysAgo, timeLimitText } from "../_adapters/overseas/common";
import { MhlwStopError } from "../_adapters/overseas/jp-mhlw/real";
import type { MhlwAdapter, MhlwDetail, MhlwNews } from "../_adapters/overseas/jp-mhlw/types";
import type { ListItem } from "./item-list";
import { customsNameHits } from "./jp-customs";
import { fingerprint } from "./jp-maff";
import { MHLW_ALL_CHEM, MHLW_LABEL, MHLW_SITE_KO, MHLW_SOURCE } from "./jp-mhlw-view";

export { MHLW_SOURCE, MHLW_SITE_KO } from "./jp-mhlw-view";
/** 실행 기록 출처(failure-streak.ts 의 해외 접두어 + jp-mhlw). 3일 연속 실패면 화면 팝업·메일 */
export const MHLW_RUN_SOURCE = "regulation-overseas-jp-mhlw";
const TABLE_DOCS = "regulation_overseas_docs";

export type MhlwClass = { kind: "altName" | "rule" | "labelSds" | "item"; comment: boolean; words: string[] };
const EXCLUDE = /セミナー|説明会|補助金|アンケート|相談窓口|意見交換会|リスクコミュニケーション/;
const COMMENT = /意見聴取|意見募集|意見公募|パブリックコメント/;
const RULE_WORDS = ["特定化学物質障害予防規則", "有機溶剤中毒予防規則", "労働安全衛生法施行令", "労働安全衛生規則", "特化則", "有機則", "鉛中毒予防規則", "四アルキル鉛中毒予防規則"];
const LABEL_WORDS = ["ラベル", "ＳＤＳ", "SDS", "通知対象物", "リスクアセスメント対象物"];
const LABEL_WITH = ["対象物質", "通知対象物", "見直し", "追加", "削除"];

/** 제목으로 분류(남기지 않으면 null). 우선순위: 제외 → 대체화학명 → 규칙 → 라벨·SDS → 우리 품목 이름 */
export function classifyMhlw(title: string, items: readonly ListItem[]): (MhlwClass & { itemNos: number[]; itemTerms: string[] }) | null {
  if (EXCLUDE.test(title)) return null;
  const hits = customsNameHits(title, items);
  const itemNos = hits.map((h) => h.no);
  const itemTerms = hits.flatMap((h) => h.terms);
  const comment = COMMENT.test(title);
  if (title.includes("代替化学名")) return { kind: "altName", comment, words: ["代替化学名"], itemNos, itemTerms };
  const rule = RULE_WORDS.filter((w) => title.includes(w));
  if (rule.length) return { kind: "rule", comment, words: rule, itemNos, itemTerms };
  const label = LABEL_WORDS.filter((w) => title.includes(w));
  const withWords = LABEL_WITH.filter((w) => title.includes(w));
  if (label.length && withWords.length) return { kind: "labelSds", comment, words: [...new Set([...label, ...withWords])], itemNos, itemTerms };
  if (itemNos.length) return { kind: "item", comment, words: [], itemNos, itemTerms };
  return null;
}

export function mhlwKind(c: Pick<MhlwClass, "kind" | "comment">): string {
  const base = { altName: "대체화학명 지침", rule: "작업장 화학물질 규칙 개정", labelSds: "라벨·SDS 대상물질", item: "작업장 화학물질 안내" }[c.kind];
  return c.comment && c.kind !== "altName" ? `${base} 의견 모집` : base;
}

/** 줄 상태: [링크 주소, 제목 지문] */
export type MhlwState = [string, string];
const STATE_MARK = " | STATE:";
export const mhlwStateOf = (n: MhlwNews): MhlwState => [n.url, fingerprint(n.title)];
export function mhlwStateFromNote(note: string | null | undefined): MhlwState[] | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    return Array.isArray(v) ? (v as MhlwState[]) : null;
  } catch {
    return null;
  }
}
export const mhlwNoteWithState = (text: string, rows: readonly MhlwNews[]) => `${text}${STATE_MARK}${JSON.stringify(rows.map(mhlwStateOf))}`;
/** 지난 상태 = STATE 가 있는 가장 최근 성공 기록(실패한 날·STATE 없는 기록은 건너뜀) */
export function mhlwLatestState(records: readonly { success: boolean; note: string | null; started_at: string }[]): MhlwState[] | null {
  for (const r of [...records].sort((a, b) => (a.started_at < b.started_at ? 1 : -1))) {
    if (!r.success) continue;
    const s = mhlwStateFromNote(r.note);
    if (s) return s;
  }
  return null;
}
export const mhlwKey = (url: string) => `mhlw:${url}`;

export type MhlwDocRow = {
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

/** 상세를 열 줄: 남길 줄 중 처음 보는 HTML 줄(PDF 는 열지 않음). 첫 실행이면 남길 줄 전부(날짜를 읽으려고) */
export function mhlwDetailTargets(rows: readonly MhlwNews[], prev: readonly MhlwState[] | null, items: readonly ListItem[], known: ReadonlySet<string>): MhlwNews[] {
  const seen = new Set((prev ?? []).map((s) => s[0]));
  return rows.filter((r) => !r.pdf && !known.has(mhlwKey(r.url)) && (!prev || !seen.has(r.url)) && classifyMhlw(r.title, items));
}

export type MhlwPlan = { baseline: boolean; docs: MhlwDocRow[]; rows: number; kept: { title: string; kind: string; date: string | null; why: string }[]; skipped: string[] };

/** 계획(순수). prev 가 null 이면 첫 실행: 날짜를 읽은 남길 줄만 기준 등록 */
export function planMhlw(opts: {
  rows: readonly MhlwNews[];
  prev: readonly MhlwState[] | null;
  details: ReadonlyMap<string, MhlwDetail | null | Error>;
  items: readonly ListItem[];
  egovRecent: readonly { title: string; url: string }[];
  known: ReadonlySet<string>;
  now: string;
}): MhlwPlan {
  const { rows, prev, items, now } = opts;
  const baseline = prev == null;
  const today = seoulDaysAgo(0, new Date(now));
  const seen = new Set((prev ?? []).map((s) => s[0]));
  const plan: MhlwPlan = { baseline, docs: [], rows: rows.length, kept: [], skipped: [] };
  for (const r of rows) {
    if (!baseline && seen.has(r.url)) continue; // 이미 본 줄
    const c = classifyMhlw(r.title, items);
    if (!c) {
      plan.skipped.push(r.title);
      continue;
    }
    const key = mhlwKey(r.url);
    if (opts.known.has(key)) continue;
    const d = opts.details.get(r.url);
    const det = d && !(d instanceof Error) ? d : null;
    // 날짜: 의견 모집이면 시작일(없으면 마감일), 아니면 본문 첫 날짜. 매일 새 줄은 찾은 날
    const bodyDate = det ? (c.comment ? (det.commentFrom ?? det.deadline) : det.firstDate) : null;
    if (baseline && !bodyDate) {
      plan.skipped.push(`${r.title} (날짜를 알 수 없어 기준 줄로 만들지 않음)`);
      continue;
    }
    const kind = mhlwKind(c);
    plan.kept.push({ title: r.title, kind, date: baseline ? bodyDate : today, why: [...c.words, ...c.itemTerms].join(", ") });
    const terms = [...c.words, ...c.itemTerms, ...(c.itemNos.length ? [] : [MHLW_ALL_CHEM])];
    if (baseline) terms.push(MHLW_LABEL.baseline);
    const egov = c.kind === "rule" || c.kind === "labelSds" ? opts.egovRecent.map((e) => `같은 무렵 e-Gov 개정: ${e.title} (${e.url})`) : [];
    plan.docs.push({
      source: MHLW_SOURCE,
      country: "JP",
      doc_key: key,
      title: r.title,
      doc_type: kind,
      issuer: "厚生労働省",
      published_on: baseline ? bodyDate : today,
      date_basis: baseline ? null : FOUND_DATE,
      effective_on: null,
      url: r.url,
      item_nos: c.itemNos,
      matched_terms: [...new Set(terms)],
      summary: [
        `분류: ${kind}`,
        c.comment && det?.commentFrom ? `의견 시작: ${det.commentFrom}` : "",
        c.comment && det?.deadline ? `의견 마감: ${det.deadline}` : "",
        r.pdf ? "원문은 PDF(후생노동성 화면에서 확인)" : "",
        c.kind === "labelSds" ? "대상 물질 목록은 원문(첨부)에서 확인" : "",
        ...egov,
      ]
        .filter(Boolean)
        .join("\n"),
      first_seen_at: baseline && bodyDate ? new Date(`${bodyDate}T09:00:00+09:00`).toISOString() : now,
      last_seen_at: now,
    });
  }
  return plan;
}

async function loadPrevState(db: SupabaseClient): Promise<MhlwState[] | null> {
  const { data, error } = await db.from("collection_runs").select("success, note, started_at").eq("source", MHLW_RUN_SOURCE).order("started_at", { ascending: false }).limit(60);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  return mhlwLatestState((data ?? []).map((r) => ({ success: Boolean(r.success), note: r.note == null ? null : String(r.note), started_at: String(r.started_at) })));
}
async function loadKnownKeys(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", MHLW_SOURCE).limit(5000);
  if (error) throw new Error(`후생성 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
/** 최근 7일 안에 새로 잡힌 e-Gov 노동안전위생 법령 줄(상세에 같이 적는다) */
async function loadEgovAnzen(db: SupabaseClient, now: string): Promise<{ title: string; url: string }[]> {
  const since = new Date(new Date(now).getTime() - 7 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "jp-egov").gte("first_seen_at", since).or("title.ilike.%労働安全衛生%,title.ilike.%特定化学物質%,title.ilike.%有機溶剤%").limit(20);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title), url: String(r.url) }));
}

export type MhlwRunResult = { skipped: string | null; calls: number; seconds: number; plan: MhlwPlan | null; errors: string[] };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 한 번 실행: 화면 1번 + 남길 새 줄 상세 → 계획 → (dry-run 이 아니면) 저장 + 상태를 실행 기록에. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀 */
export async function runMhlwCheck(opts: {
  db: SupabaseClient;
  adapter: MhlwAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  /**
   * 운영 1회용(run-jp-mhlw.mjs --baseline): 지난 상태가 있어도 첫 실행처럼 남길 줄을 골라 "기준 등록"(알림 없음)으로 넣는다.
   * 06:30 이 먼저 돌아 상태만 남았어도 2줄이 들어가고, 이미 저장한 줄은 열쇠로 건너뛴다.
   */
  forceBaseline?: boolean;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<MhlwRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: MhlwRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  let rows: MhlwNews[] = [];
  try {
    const [stored, known, egov] = await Promise.all([loadPrevState(opts.db), loadKnownKeys(opts.db), loadEgovAnzen(opts.db, now)]);
    const prev = opts.forceBaseline ? null : stored;
    rows = await opts.adapter.shinchaku();
    const details = new Map<string, MhlwDetail | null | Error>();
    for (const r of mhlwDetailTargets(rows, prev, opts.items, known)) {
      try {
        details.set(r.url, await opts.adapter.detail(r.url));
      } catch (e) {
        details.set(r.url, e instanceof Error ? e : new Error(String(e)));
        if (e instanceof MhlwStopError) throw e; // 막혔으면 오늘은 더 묻지 않는다
      }
    }
    result.plan = planMhlw({ rows, prev, details, items: opts.items, egovRecent: egov, known, now });
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun && result.plan.docs.length) {
      const { error } = await opts.db.from(TABLE_DOCS).insert(result.plan.docs);
      if (error) {
        if (/source_check|violates check constraint/i.test(error.message)) {
          result.skipped = `출처 제약에 jp-mhlw 가 없음(migration 전): ${error.message}`;
          opts.log(`${MHLW_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw new Error(`후생성 줄 저장 실패: ${error.message}`);
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const text = p ? `${p.baseline ? "기준 등록" : "매일"}, 요청 ${result.calls}번, ${result.seconds}초, 新着 ${p.rows}줄, 새 줄 ${p.docs.length}` : `요청 ${result.calls}번, 계획 없음`;
  const note = p && !result.errors.length ? mhlwNoteWithState(text, rows) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${MHLW_SITE_KO} [${MHLW_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
