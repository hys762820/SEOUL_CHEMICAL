// 대만 經濟部國際貿易署(trade.gov.tw) 공고 감시(2026-12-10, 93단계). 06:30 해외 확인이 사이트들과 동시에 부른다.
//
// - 매일: 공고 RSS 1번 → 처음 보는 공고(pid) 중 수출입 규정 변경·수출 통제·반덤핑·세이프가드 분류만 상세 1번(+ "等N項"이면 첨부 貨品變更明細表 PDF 1번).
// - 남기는 규칙(담당자 결정): CCC 앞 6자리가 우리 품목 HS6 과 맞거나, 제목·본문에 우리 품목 번체 이름이 있을 때만. 화학 류(28·29·31·38)만으로는 남기지 않는다.
// - 公示送達(공시송달)은 어댑터가 읽자마자 버린다(parse.ts). 여기·DB·로그·실행 기록 어디에도 제목·링크·개수가 오지 않는다.
// - 상태(본 공고 pid, 公示送達 제외)는 실행 기록 note "STATE:"(STATE 가 있는 가장 최근 성공 기록), 같은 줄은 열쇠 tw-trade:<pid> 로 한 번만(90~92단계 방식).
// - 첫 실행(상태 없음)은 상태만. 올해 이력은 run-tw-trade.mjs --baseline(목록 데이터, --since 기본 2026-01-01) → 기준 등록(알림 없음).

import { timeLimitText } from "../_adapters/overseas/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TwTradeStopError } from "../_adapters/overseas/tw-trade/real";
import { TABLE_PDF_MAX, cccCodes, detailUrl, hs6OfCcc, moreItems, ruleCodes, tablePdfs } from "../_adapters/overseas/tw-trade/parse";
import type { TwDetail, TwNotice, TwTradeAdapter } from "../_adapters/overseas/tw-trade/types";
import type { ListItem } from "./item-list";
import { itemOverseasTerms } from "./overseas-names";
import { TW_TRADE_LABEL, TW_TRADE_SITE_KO, TW_TRADE_SOURCE } from "./tw-trade-view";
import { toHant } from "./zh-hant";

export { TW_TRADE_SOURCE, TW_TRADE_SITE_KO } from "./tw-trade-view";
export const TW_TRADE_RUN_SOURCE = "regulation-overseas-tw-trade";
const TABLE_DOCS = "regulation_overseas_docs";
/** 올해 이력 상한(목록 쪽 + 상세 + PDF). 214건 ≈ 22쪽(2026-12-10) */
const BASELINE_MAX_PAGES = 60;

/** 분류(제목으로). 公示送達은 어댑터에서 이미 빠졌다 */
export type TwKind = "control" | "remedy" | "rule" | "other";
const CONTROL = /戰略性高科技貨品|出口管制|輸出管制|出口禁令|禁止輸出|實體管理名單|制裁|敏感貨品/;
const REMEDY = /反傾銷|平衡稅|防衛措施|進口救濟|貿易救濟|傾銷/;
const RULE = /輸出入規定|輸出規定|輸入規定|貨品分類|CCC\s*\d|限制輸出貨品表|限制輸入貨品表|委託查核|海關協助查核|輸入許可|輸出許可|簽證|管制/;
export function twKind(title: string): TwKind {
  if (CONTROL.test(title)) return "control";
  if (REMEDY.test(title)) return "remedy";
  if (RULE.test(title)) return "rule";
  return "other";
}
export const TW_KIND_KO: Readonly<Record<Exclude<TwKind, "other">, string>> = {
  rule: "대만 수출입 규정 변경",
  control: "대만 수출 통제",
  remedy: "대만 반덤핑·세이프가드",
};

/** 품목별 번체 이름·HS6. 표에 없는 글자는 missing 으로(실행 기록 note 에 알림) */
export function twItemTerms(items: readonly ListItem[]): { terms: { no: number; nameKo: string; hs6: string; names: string[] }[]; missing: string[] } {
  const missing = new Set<string>();
  const terms = items.map((it) => {
    const names = itemOverseasTerms(it, "zh").map((n) => {
      const h = toHant(n);
      h.missing.forEach((c) => missing.add(c));
      return h.text;
    });
    return { no: it.no, nameKo: it.nameKo, hs6: String(it.hs6 ?? "").replace(/\D/g, "").slice(0, 6), names: [...new Set(names)] };
  });
  return { terms, missing: [...missing] };
}

export type TwMatch = { itemNos: number[]; names: string[]; codes: string[] };
/**
 * 글·CCC 번호와 품목 맞추기. 이름은 긴 것부터 맞추고 맞은 자리는 가린다("磷酸二氫銨"에 "磷酸"이 다시 걸리지 않게).
 * codes = 우리 품목 HS6 과 맞은 CCC 번호만.
 */
export function twMatch(text: string, codes: readonly string[], terms: ReturnType<typeof twItemTerms>["terms"]): TwMatch {
  const hit = new Set<number>();
  const names: string[] = [];
  const all = terms.flatMap((t) => t.names.map((n) => ({ no: t.no, n }))).sort((a, b) => b.n.length - a.n.length);
  let rest = text;
  for (const { no, n } of all) {
    if (!n || !rest.includes(n)) continue;
    hit.add(no);
    names.push(n);
    rest = rest.split(n).join("□".repeat(n.length));
  }
  const matchedCodes: string[] = [];
  for (const c of codes) {
    const nos = terms.filter((t) => t.hs6 && t.hs6 === hs6OfCcc(c)).map((t) => t.no);
    if (nos.length) {
      nos.forEach((n) => hit.add(n));
      matchedCodes.push(c);
    }
  }
  return { itemNos: [...hit].sort((a, b) => a - b), names: [...new Set(names)], codes: matchedCodes };
}

/**
 * 상태(실행 기록 note "STATE:") = { seen: 본 RSS pid(公示送達 제외), pending: 아직 못 끝낸 공고 }.
 * pending = 하루 요청 상한(30번)에 걸렸거나 상세·첨부 PDF 받기·읽기가 실패한 공고 → 다음 날 먼저 다시 한다(RSS 에서 밀려나도 pid·제목·날짜로).
 * 실패한 날도 상태를 남기므로(pending 포함) STATE 가 있는 가장 최근 기록을 성공 여부와 상관없이 쓴다. 옛 모양(pid 배열)은 seen 으로 읽는다.
 */
export type TwPending = { pid: string; title: string; date: string | null };
export type TwState = { seen: string[]; pending: TwPending[] };
const STATE_MARK = " | STATE:";
export function twStateFromNote(note: string | null | undefined): TwState | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    if (Array.isArray(v)) return { seen: v.map(String), pending: [] };
    if (v && Array.isArray(v.seen))
      return {
        seen: v.seen.map(String),
        pending: Array.isArray(v.pending) ? v.pending.filter((x: TwPending) => x && x.pid).map((x: TwPending) => ({ pid: String(x.pid), title: String(x.title ?? ""), date: x.date ? String(x.date) : null })) : [],
      };
    return null;
  } catch {
    return null;
  }
}
export function twLatestState(records: readonly { success: boolean; note: string | null; started_at: string }[]): TwState | null {
  for (const r of [...records].sort((a, b) => (a.started_at < b.started_at ? 1 : -1))) {
    const s = twStateFromNote(r.note);
    if (s) return s;
  }
  return null;
}
export const twNoteWithState = (text: string, rows: readonly TwNotice[], pending: readonly TwNotice[] = []) =>
  `${text}${STATE_MARK}${JSON.stringify({ seen: rows.map((r) => r.pid), pending: pending.map((r) => ({ pid: r.pid, title: r.title, date: r.date })) })}`;
export const twKey = (pid: string) => `tw-trade:${pid}`;

/**
 * 상세를 열 공고: 남길 수 있는 분류이고, 지난번 남은 공고(pending, 먼저) + (매일) 처음 보는 pid 이거나 (--baseline) 전부. 이미 저장한 열쇠는 건너뜀.
 * 첫 실행(상태 없음)은 없음.
 */
export function twDetailTargets(rows: readonly TwNotice[], prev: TwState | null, known: ReadonlySet<string>, baseline: boolean): TwNotice[] {
  if (!baseline && !prev) return [];
  const seen = new Set(prev?.seen ?? []);
  const pend = (prev?.pending ?? []).map((p) => rows.find((r) => r.pid === p.pid) ?? { pid: p.pid, title: p.title, url: detailUrl(p.pid), date: p.date, body: "" });
  const fresh = rows.filter((r) => baseline || !seen.has(r.pid));
  const all = [...pend, ...fresh].filter((r, i, arr) => arr.findIndex((x) => x.pid === r.pid) === i);
  return all.filter((r) => twKind(r.title) !== "other" && !known.has(twKey(r.pid)));
}
/** CCC 를 찾을 첨부 PDF: "等N項" 공고만(분류는 twDetailTargets 가 이미 골랐다), tablePdfs 규칙(明細表 먼저, 公告·函·說明 건너뜀, 최대 3개) */
export const twTablePdfs = (r: TwNotice, d: TwDetail | null) => (d && moreItems(`${r.title} ${d.body}`) ? tablePdfs(d.attachments) : []);

/** tw-moj 법령 줄(제목 = 법령 이름) 중 이 공고가 개정하는 것: 제목에 이름 + 修正·訂定·廢止, "…法第十一條" 같은 조문 인용은 뺌 */
export function twMojLinks(title: string, laws: readonly { title: string; url: string }[]): { title: string; url: string }[] {
  if (!/修正|訂定|廢止/.test(title)) return [];
  return laws.filter((l) => l.title && title.includes(l.title) && !title.includes(`${l.title}第`));
}

export type TwDocRow = {
  source: string;
  country: "TW";
  doc_key: string;
  title: string;
  doc_type: string;
  issuer: string;
  published_on: string | null;
  effective_on: null;
  url: string;
  item_nos: number[];
  matched_terms: string[];
  summary: string;
  first_seen_at: string;
  last_seen_at: string;
};
/** tables = 첨부 PDF 에서 CCC 를 찾은 공고 수 */
export type TwPlan = { docs: TwDocRow[]; rows: number; targets: number; tables: number; pdfs: number; baseline: boolean; missingHant: string[] };

/** 계획(순수). 상세·明細表 번호는 run 이 받아 넘긴다(Error = 못 읽음 → 그 줄은 다음에 다시) */
export function planTwTrade(opts: {
  targets: readonly TwNotice[];
  details: ReadonlyMap<string, TwDetail | null | Error>;
  /** 공고 주소 → 첨부 PDF 들에서 꺼낸 CCC(하나도 없으면 null) */
  tables: ReadonlyMap<string, string[] | null | Error>;
  /** 연 첨부 PDF 수(실행 기록용) */
  pdfs?: number;
  items: readonly ListItem[];
  /** 대만 法規資料庫(tw-moj) 법령 줄: 같은 법령 개정 공고면 상세에 연결 */
  mojLaws: readonly { title: string; url: string }[];
  /** 94단계: 최근 30일 안의 대만 세관 반덤핑 줄(사건 물품 이름·제목·주소). 이 공고 제목에 같은 물품이 있으면 서로 연결하고 메일은 한 번만 */
  customsCases?: readonly { goods: string; title: string; url: string }[];
  baseline: boolean;
  now: string;
  rows: number;
}): TwPlan {
  const { terms, missing } = twItemTerms(opts.items);
  const plan: TwPlan = { docs: [], rows: opts.rows, targets: opts.targets.length, tables: 0, pdfs: opts.pdfs ?? 0, baseline: opts.baseline, missingHant: missing };
  for (const r of opts.targets) {
    const kind = twKind(r.title);
    if (kind === "other") continue;
    const d = opts.details.get(r.url);
    if (d instanceof Error) continue;
    const body = d?.body ?? r.body;
    const text = `${r.title}\n${body}`;
    const t = opts.tables.get(r.url);
    const tableCodes = Array.isArray(t) ? t : [];
    if (Array.isArray(t)) plan.tables += 1;
    const m = twMatch(text, [...new Set([...cccCodes(text), ...tableCodes])], terms);
    if (!m.itemNos.length) continue;
    const more = moreItems(text);
    const rules = ruleCodes(text);
    const date = d?.issuedOn ?? r.date;
    // 같은 법령 개정 공고: 제목에 법령 이름 + 修正·訂定·廢止(본문의 "依據：貿易法第十一條" 같은 인용은 연결하지 않음)
    const moj = twMojLinks(r.title, opts.mojLaws);
    const same = kind === "remedy" ? (opts.customsCases ?? []).filter((c) => c.goods && r.title.includes(c.goods)) : [];
    plan.docs.push({
      source: TW_TRADE_SOURCE,
      country: "TW",
      doc_key: twKey(r.pid),
      title: r.title,
      doc_type: TW_KIND_KO[kind],
      issuer: d?.issuer ?? "經濟部國際貿易署",
      published_on: date,
      effective_on: null,
      url: r.url,
      item_nos: m.itemNos,
      matched_terms: [...m.names, ...m.codes.map((c) => `CCC ${c}`), ...(opts.baseline ? [TW_TRADE_LABEL.baseline] : []), ...(same.length ? [TW_TRADE_LABEL.sameCase] : [])],
      summary: [
        `공고 날짜: ${date ?? "-"}`,
        d?.docNo ? `발문 번호: ${d.docNo}` : "",
        m.codes.length ? `CCC 코드(우리 품목 HS 와 맞음): ${m.codes.join(", ")}` : "",
        m.names.length ? `품목 이름: ${m.names.join(", ")}` : "",
        rules.length ? `수출입 규정 코드: ${rules.join(", ")}` : "",
        more ? (Array.isArray(t) ? `대상 ${more}개 품목: 첨부 PDF 에서 확인함` : `대상 ${more}개 품목 중 첫 품목만 확인(나머지는 원문 첨부에서 확인)`) : "",
        ...moj.map((l) => `같은 법령 개정(대만 法規資料庫): ${l.title} (${l.url})`),
        ...same.map((c) => `같은 사건(대만 세관): ${c.title} (${c.url})`),
      ]
        .filter(Boolean)
        .join("\n"),
      first_seen_at: opts.baseline && date ? new Date(`${date}T09:00:00+08:00`).toISOString() : opts.now,
      last_seen_at: opts.now,
    });
  }
  return plan;
}

/**
 * 지난 상태: STATE 가 있는 실행 기록만 골라 가장 최근 1개(94단계 고침). 예전에는 최근 60개 기록만 읽어,
 * STATE 없는 기록(실행 도중 실패)이 60번 넘게 이어지면 상태가 없다고 보고 첫 실행처럼 상태만 남겼다.
 */
export async function loadLatestStateNote(db: SupabaseClient, runSource: string): Promise<{ success: boolean; note: string | null; started_at: string }[]> {
  const { data, error } = await db
    .from("collection_runs")
    .select("success, note, started_at")
    .eq("source", runSource)
    .like("note", `%${STATE_MARK}%`)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  return (data ?? []).map((r) => ({ success: Boolean(r.success), note: r.note == null ? null : String(r.note), started_at: String(r.started_at) }));
}
async function loadPrevState(db: SupabaseClient): Promise<TwState | null> {
  return twLatestState(await loadLatestStateNote(db, TW_TRADE_RUN_SOURCE));
}
async function loadKnownKeys(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", TW_TRADE_SOURCE).limit(10_000);
  if (error) throw new Error(`국제무역서 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
/** 최근 30일 안의 대만 세관(tw-customs) 반덤핑 줄: summary 의 "사건 물품: …" 로 물품 이름. 읽기 오류(표·출처 전)면 없음 */
async function loadRecentCustomsCases(db: SupabaseClient, now: string): Promise<{ goods: string; title: string; url: string }[]> {
  const since = new Date(new Date(now).getTime() - 30 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url, summary").eq("source", "tw-customs").gte("first_seen_at", since).limit(200);
  if (error) return [];
  return (data ?? [])
    .map((r) => ({ goods: String(r.summary ?? "").match(/사건 물품: ([^\n]+)/)?.[1]?.trim() ?? "", title: String(r.title ?? ""), url: String(r.url ?? "") }))
    .filter((c) => c.goods);
}
/** tw-moj 법령 줄(법령 이름 = 제목) */
async function loadMojLaws(db: SupabaseClient): Promise<{ title: string; url: string }[]> {
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "tw-moj").limit(200);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title ?? ""), url: String(r.url ?? "") }));
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 올해 이력: 목록 데이터를 since~오늘 쪽마다(10줄) 끝까지 */
async function listSince(adapter: TwTradeAdapter, since: string, today: string): Promise<TwNotice[]> {
  const out: TwNotice[] = [];
  for (let page = 0; page < BASELINE_MAX_PAGES; page++) {
    const r = await adapter.list(since, today, page);
    out.push(...r.rows.filter((x) => !out.some((y) => y.pid === x.pid)));
    if (!r.rows.length || (page + 1) * 10 >= r.count) break;
  }
  return out;
}

/** 06:30 하루 요청 상한(RSS 포함, 2026-12-10 담당자 결정). 넘으면 남은 공고는 상태 pending 으로 다음 날 이어서. --baseline 은 상한 없음 */
export const TW_DAILY_MAX_CALLS = 30;

export type TwTradeRunResult = { skipped: string | null; calls: number; seconds: number; plan: TwPlan | null; errors: string[]; pending: string[] };

/**
 * 한 번 실행. baseline = 올해 이력을 기준 등록. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀.
 * 공고 하나 = 상세 1 + ("等N項"이면) 첨부 PDF 최대 3. 시작 전에 남은 요청으로 끝낼 수 있는지 보고, 모자라면 pending 으로 넘긴다.
 * 상세·PDF 받기·읽기 실패(시간 초과·PDF 아님·글자 추출 오류)는 "CCC 없음"이 아니라 실패 → 그 공고는 pending(다음 날 다시), 실행은 실패로 기록.
 */
export async function runTwTradeCheck(opts: {
  db: SupabaseClient;
  adapter: TwTradeAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  baseline?: { since: string };
  /** 하루 요청 상한(시험용으로 바꿀 수 있음). 기본 TW_DAILY_MAX_CALLS, --baseline 은 상한 없음 */
  maxCalls?: number;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<TwTradeRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: TwTradeRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [], pending: [] };
  const budget = opts.baseline ? Infinity : (opts.maxCalls ?? TW_DAILY_MAX_CALLS);
  let rss: TwNotice[] | null = null;
  let prev: TwState | null = null;
  const pending: TwNotice[] = [];
  let capped = 0;
  try {
    const [p, known, moj, customsCases] = await Promise.all([loadPrevState(opts.db), loadKnownKeys(opts.db), loadMojLaws(opts.db), loadRecentCustomsCases(opts.db, now)]);
    prev = p;
    rss = await opts.adapter.rss();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(startedAt);
    const pool = opts.baseline ? [...(await listSince(opts.adapter, opts.baseline.since, today)), ...rss] : rss;
    const rows = pool.filter((r, i) => pool.findIndex((x) => x.pid === r.pid) === i && (!opts.baseline || (r.date ?? "9999") >= opts.baseline.since));
    const targets = twDetailTargets(rows, prev, known, Boolean(opts.baseline));
    const done: TwNotice[] = [];
    const details = new Map<string, TwDetail | null | Error>();
    const tables = new Map<string, string[] | null | Error>();
    let pdfs = 0;
    let stopped = false;
    for (const r of targets) {
      // 남은 요청으로 이 공고를 끝낼 수 있나(제목·RSS 본문에 等N項이면 PDF 3개까지 잡아 둔다)
      const need = 1 + (moreItems(`${r.title} ${r.body}`) ? TABLE_PDF_MAX : 0);
      if (stopped || opts.adapter.calls + need > budget) {
        if (!stopped) capped += 1;
        pending.push(r);
        continue;
      }
      try {
        const d = await opts.adapter.detail(r.url);
        // "等N項": 첨부 PDF 최대 3개(明細表 먼저)에서 CCC 만. 明細表에서 찾으면 거기서 멈춘다. PDF 를 다 읽었는데 하나도 없으면 null → "첫 품목만 확인"
        const pdfList = twTablePdfs(r, d);
        if (opts.adapter.calls + pdfList.length > budget) {
          capped += 1;
          pending.push(r); // 본문에서야 等N項을 알았고 PDF 를 받을 요청이 모자람 → 다음 날 상세부터 다시
          continue;
        }
        if (pdfList.length) {
          const found = new Set<string>();
          for (const f of pdfList) {
            pdfs += 1;
            for (const c of await opts.adapter.tableCodes(f.url)) found.add(c); // 실패는 던진다(아래 catch → pending)
            if (found.size && /明細表/.test(f.name)) break;
          }
          tables.set(r.url, found.size ? [...found] : null);
        }
        details.set(r.url, d);
        done.push(r);
      } catch (e) {
        pending.push(r);
        if (e instanceof TwTradeStopError) {
          stopped = true; // 막혔으면 오늘은 더 묻지 않는다(남은 공고는 pending)
          result.errors.push(errText(e));
        } else result.errors.push(`공고 ${r.pid} 상세·첨부를 읽지 못함(다음에 다시): ${errText(e)}`);
      }
    }
    result.plan = planTwTrade({ targets: done, details, tables, pdfs, items: opts.items, mojLaws: moj, customsCases, baseline: Boolean(opts.baseline), now, rows: rows.length });
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun && result.plan.docs.length) {
      const { error } = await opts.db.from(TABLE_DOCS).insert(result.plan.docs);
      if (error) {
        if (/source_check|violates check constraint/i.test(error.message)) {
          result.skipped = `출처 제약에 tw-trade 가 없음(migration 전): ${error.message}`;
          opts.log(`${TW_TRADE_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw new Error(`국제무역서 줄 저장 실패: ${error.message}`);
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  result.pending = pending.map((r) => r.pid);
  const p = result.plan;
  const mode = opts.baseline ? `기준 등록(${opts.baseline.since} 이후)` : prev ? "매일" : "첫 실행(상태만)";
  const text = p
    ? `${mode}, 요청 ${result.calls}번, ${result.seconds}초, 공고 ${p.rows}줄, 상세 ${p.targets}, 첨부 PDF ${p.pdfs}(CCC 찾은 공고 ${p.tables}), 새 줄 ${p.docs.length}` +
      (pending.length ? `, 다음에 이어서 ${pending.length}건(상한 ${capped}·실패 ${pending.length - capped})` : "") +
      (p.missingHant.length ? `, 번체 표에 없는 글자: ${p.missingHant.join("")}` : "")
    : `요청 ${result.calls}번, 계획 없음`;
  // RSS 를 읽었으면 실패한 날도 상태(본 pid + 남은 공고)를 남긴다. 저장 실패(계획은 있는데 insert 오류)면 상태를 넘기지 않는다
  const saveFailed = result.errors.some((e) => e.startsWith("국제무역서 줄 저장 실패"));
  const note = rss && p && !saveFailed && !late ? twNoteWithState(text, rss, pending) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${TW_TRADE_SITE_KO} [${TW_TRADE_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
