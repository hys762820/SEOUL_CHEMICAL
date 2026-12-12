// 일본 消費者庁(caa.go.jp) 식품첨가물 감시(2026-12-10, 97단계). 06:30 해외 확인이 사이트들과 동시에 부른다.
//
// 1. 「第2 添加物」 개정 고시(…/food_additives/second_additive_01): 처음 보는 고시(고시 번호)마다 신구대조표 PDF 1번.
//    규격기준 개정: 각조 제목(일본어 이름 + 영어 이름 줄)에 우리 품목 이름이 통째로 나올 때만 "일본 식품첨가물 기준 개정"(담당자 결정).
//    본문 글자(시약·시험법 속 이름)로는 맞추지 않는다 → 시약·시험법만 바뀐 고시(8/28 제104호)는 저장하지 않고 상태에만.
//    기존첨가물 명부 개정: 신구대조표 글자에 우리 품목 이름이 있으면 "일본 기존첨가물 삭제".
// 2. 통지(식품첨가물 첫 화면 "[令和…付け消食基第…号]제목"): 처음 보는 줄 중 제목에 우리 품목 이름이 있을 때만(新規指定 → 지정, 公定書 → 공정서, 規格基準 → 기준 개정).
//    이름이 없는 통지는 같은 날 고시 줄 상세에 "통지" 링크로만.
// - 이름: itemOverseasTerms "ja"(+ JA_ALT) + 일본 첨가물 이름 규칙 JA_ADDITIVE_ALIAS(우리 ja 이름 → 첨가물 목록 표기, 품목 번호가 아니라 이름으로 → 추가 품목에도).
//   일반 글은 긴 이름부터 맞추고 맞은 자리를 가리며, 앞 글자가 가타카나·한자이면(ポリリン酸 속 リン酸) 맞지 않음.
// - 상태(본 고시 번호·통지 주소)는 실행 기록 note "STATE:" 중 STATE 있는 최신 1개(tw-trade loadLatestStateNote). 실패한 날은 상태를 넘기지 않는다.

import { timeLimitText } from "../_adapters/overseas/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { headingNames, tableHeadings } from "../_adapters/overseas/jp-caa/parse";
import type { CaaKokuji, CaaNotice, JpCaaAdapter } from "../_adapters/overseas/jp-caa/types";
import type { ListItem } from "./item-list";
import { itemOverseasTerms } from "./overseas-names";
import { loadLatestStateNote } from "./tw-trade";
import { JP_CAA_LABEL, JP_CAA_POLYPHOSPHATE_NOTE, JP_CAA_SITE_KO, JP_CAA_SOURCE } from "./jp-caa-view";

export { JP_CAA_SOURCE, JP_CAA_SITE_KO } from "./jp-caa-view";
export const JP_CAA_RUN_SOURCE = "regulation-overseas-jp-caa";
const TABLE_DOCS = "regulation_overseas_docs";

export const JP_CAA_KIND = {
  standards: "일본 식품첨가물 기준 개정",
  designation: "일본 식품첨가물 지정",
  existing: "일본 기존첨가물 삭제",
  koteisho: "일본 식품첨가물 공정서",
  notice: "일본 식품첨가물 통지",
} as const;

/**
 * 일본 첨가물 이름 규칙(2026-12-10 담당자 결정): 우리 ja 이름 → 첨가물 목록(지정첨가물 목록·규격기준 각조) 표기.
 * 품목 번호가 아니라 이름으로 걸어, 같은 ja 이름을 가진 추가 품목에도 쓰인다. jp-egov 검색어(JA_ALT)에는 넣지 않는다(요청 수가 늘지 않게).
 */
export const JA_ADDITIVE_ALIAS: Readonly<Record<string, readonly string[]>> = {
  トリポリリン酸ナトリウム: ["ポリリン酸ナトリウム"],
  ヒプロメロース: ["ヒドロキシプロピルメチルセルロース"],
  リン酸二アンモニウム: ["リン酸水素二アンモニウム"],
  亜硫酸水素ナトリウム: ["ピロ亜硫酸ナトリウム"],
};
const POLYPHOSPHATE = "ポリリン酸ナトリウム";

/** 품목마다 첨가물 이름(ja 이름 + 이름 규칙) */
export function additiveTerms(items: readonly ListItem[]): { no: number; names: string[] }[] {
  return items
    .map((it) => {
      const ja = itemOverseasTerms(it, "ja");
      return { no: it.no, names: [...new Set([...ja, ...ja.flatMap((n) => JA_ADDITIVE_ALIAS[n] ?? [])])] };
    })
    .filter((t) => t.names.length);
}

const norm = (s: string) => s.replace(/[\s　]/g, "");
export type CaaMatch = { itemNos: number[]; names: string[]; polyphosphate: boolean };

/** 각조 제목(본 이름·별명)과 이름이 통째로 같을 때만 */
export function matchHeadings(headings: readonly { ja: string; en: string }[], terms: ReturnType<typeof additiveTerms>): CaaMatch & { headings: string[] } {
  const hit = new Set<number>();
  const names = new Set<string>();
  const heads: string[] = [];
  for (const h of headings) {
    const hn = headingNames(h.ja).map(norm);
    let used = false;
    for (const t of terms)
      for (const n of t.names)
        if (hn.includes(norm(n))) {
          hit.add(t.no);
          names.add(n);
          used = true;
        }
    if (used) heads.push(`${h.ja} (${h.en})`);
  }
  return { itemNos: [...hit].sort((a, b) => a - b), names: [...names], polyphosphate: names.has(POLYPHOSPHATE), headings: heads };
}

const PREV_BAD = /[ァ-ヶー一-龥]/;
const NEXT_BAD = /[ァ-ヶー一二三四五六七八九十]/;
/** 일반 글(통지 제목·명부 표): 긴 이름부터, 맞은 자리는 가리고, 앞뒤가 이어지는 화학 이름이면 맞지 않음 */
export function matchText(text: string, terms: ReturnType<typeof additiveTerms>): CaaMatch {
  const all = terms.flatMap((t) => t.names.map((n) => ({ no: t.no, n }))).sort((a, b) => b.n.length - a.n.length);
  let rest = text;
  const hit = new Set<number>();
  const names = new Set<string>();
  for (const { no, n } of all) {
    let at = rest.indexOf(n);
    let ok = false;
    while (at >= 0) {
      const before = at > 0 ? rest[at - 1] : "";
      const after = rest[at + n.length] ?? "";
      if (!(before && PREV_BAD.test(before)) && !(after && NEXT_BAD.test(after))) ok = true;
      at = rest.indexOf(n, at + n.length);
    }
    if (!ok) continue;
    hit.add(no);
    names.add(n);
    rest = rest.split(n).join("□".repeat(n.length));
  }
  return { itemNos: [...hit].sort((a, b) => a - b), names: [...names], polyphosphate: names.has(POLYPHOSPHATE) };
}

export const noticeKind = (title: string) =>
  /新規指定|の指定/.test(title) ? JP_CAA_KIND.designation : /公定書/.test(title) ? JP_CAA_KIND.koteisho : /規格基準/.test(title) ? JP_CAA_KIND.standards : JP_CAA_KIND.notice;

export type CaaDocRow = {
  source: string;
  country: "JP";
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
export type CaaPlan = { docs: CaaDocRow[]; counts: { kokuji: number; kokujiHits: number; notices: number; noticeHits: number } };

/** 계획(순수). tables = 고시 번호 → 신구대조표 글자 */
export function planJpCaa(opts: {
  kokuji: readonly CaaKokuji[];
  tables: ReadonlyMap<string, string>;
  notices: readonly CaaNotice[];
  allNotices: readonly CaaNotice[]; // 같은 날 통지 링크용(목록 전체)
  items: readonly ListItem[];
  known: ReadonlySet<string>;
  egovRecent: readonly { title: string; url: string }[];
  baseline: boolean;
  now: string;
}): CaaPlan {
  const terms = additiveTerms(opts.items);
  const plan: CaaPlan = { docs: [], counts: { kokuji: opts.kokuji.length, kokujiHits: 0, notices: opts.notices.length, noticeHits: 0 } };
  const push = (d: Omit<CaaDocRow, "source" | "country" | "effective_on" | "first_seen_at" | "last_seen_at">, day: string | null) => {
    if (opts.known.has(d.doc_key) || plan.docs.some((x) => x.doc_key === d.doc_key)) return;
    const same = opts.egovRecent;
    plan.docs.push({
      ...d,
      source: JP_CAA_SOURCE,
      country: "JP",
      effective_on: null,
      matched_terms: [...new Set([...d.matched_terms, ...(opts.baseline ? [JP_CAA_LABEL.baseline] : []), ...(same.length ? [JP_CAA_LABEL.sameEgov] : [])])],
      summary: [d.summary, ...same.map((e) => `같은 무렵 e-Gov 개정: ${e.title} (${e.url})`)].filter(Boolean).join("\n"),
      first_seen_at: opts.baseline && day ? new Date(`${day}T09:00:00+09:00`).toISOString() : opts.now,
      last_seen_at: opts.now,
    });
  };
  // 1. 고시
  for (const k of opts.kokuji) {
    const text = opts.tables.get(k.id) ?? "";
    const m = k.kind === "standards" ? matchHeadings(tableHeadings(text), terms) : { ...matchText(text, terms), headings: [] as string[] };
    if (!m.itemNos.length) continue; // 시약·시험법만 바뀐 고시 등: 상태에만
    plan.counts.kokujiHits += 1;
    const sameDay = opts.allNotices.filter((n) => n.date && n.date === k.date);
    push(
      {
        doc_key: `jp-caa:kokuji:${k.number}`,
        title: k.title,
        doc_type: k.kind === "standards" ? JP_CAA_KIND.standards : JP_CAA_KIND.existing,
        issuer: "消費者庁",
        published_on: k.date,
        url: k.url,
        item_nos: m.itemNos,
        matched_terms: m.names,
        summary: [
          `고시: ${k.number}`,
          `날짜: ${k.date ?? "-"}`,
          m.headings.length ? `바뀐 각조: ${m.headings.join(", ")}` : `걸린 이름: ${m.names.join(", ")}`,
          m.polyphosphate ? JP_CAA_POLYPHOSPHATE_NOTE : "",
          "바뀐 내용은 원문(신구대조표)에서 확인",
          k.tableUrl ? `신구대조표: ${k.tableUrl}` : "",
          ...sameDay.map((n) => `통지: ${n.title} (${n.url})`),
        ]
          .filter(Boolean)
          .join("\n"),
      },
      k.date,
    );
  }
  // 2. 통지(제목에 우리 품목 이름이 있을 때만)
  for (const n of opts.notices) {
    const m = matchText(n.title, terms);
    if (!m.itemNos.length) continue;
    plan.counts.noticeHits += 1;
    push(
      {
        doc_key: `jp-caa:notice:${n.url}`,
        title: n.title,
        doc_type: noticeKind(n.title),
        issuer: "消費者庁",
        published_on: n.date,
        url: n.url,
        item_nos: m.itemNos,
        matched_terms: m.names,
        summary: [`통지: ${n.docNo || "-"}`, `날짜: ${n.date ?? "-"}`, m.polyphosphate ? JP_CAA_POLYPHOSPHATE_NOTE : "", "바뀐 내용은 원문(PDF)에서 확인"].filter(Boolean).join("\n"),
      },
      n.date,
    );
  }
  return plan;
}

export type CaaState = { kokuji: string[]; notices: string[] };
const STATE_MARK = " | STATE:";
export function caaStateFromNote(note: string | null | undefined): CaaState | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    return v && Array.isArray(v.kokuji) ? { kokuji: v.kokuji.map(String), notices: (v.notices ?? []).map(String) } : null;
  } catch {
    return null;
  }
}
export const caaNoteWithState = (text: string, s: CaaState) => `${text}${STATE_MARK}${JSON.stringify(s)}`;

async function loadKnown(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", JP_CAA_SOURCE).limit(10_000);
  if (error) throw new Error(`소비자청 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
/** 최근 7일 안에 새로 잡힌 e-Gov 식품위생법령 줄(같은 개정이면 서로 링크, 메일 한 번) */
async function loadEgovFood(db: SupabaseClient, now: string): Promise<{ title: string; url: string }[]> {
  const since = new Date(new Date(now).getTime() - 7 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "jp-egov").gte("first_seen_at", since).or("title.ilike.%食品衛生法%,title.ilike.%添加物%").limit(20);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title), url: String(r.url) }));
}

export type JpCaaRunResult = { skipped: string | null; calls: number; seconds: number; plan: CaaPlan | null; errors: string[] };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 한 번 실행. baseline = 올해 이력(since 이후 고시·통지) 기준 등록. 첫 실행은 상태만. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀 */
export async function runJpCaaCheck(opts: {
  db: SupabaseClient;
  adapter: JpCaaAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  baseline?: { since: string };
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<JpCaaRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: JpCaaRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  let state: CaaState | null = null;
  let prev: CaaState | null = null;
  try {
    const [notes, known, egovRecent] = await Promise.all([loadLatestStateNote(opts.db, JP_CAA_RUN_SOURCE), loadKnown(opts.db), loadEgovFood(opts.db, now)]);
    prev = caaStateFromNote(notes[0]?.note);
    const since = opts.baseline?.since;
    const allNotices = await opts.adapter.notices();
    const allKokuji = await opts.adapter.kokuji();
    const seenK = new Set(prev?.kokuji ?? []);
    const seenN = new Set(prev?.notices ?? []);
    const kokuji = since ? allKokuji.filter((k) => (k.date ?? "") >= since) : prev ? allKokuji.filter((k) => !seenK.has(k.id)) : [];
    const notices = since ? allNotices.filter((n) => (n.date ?? "") >= since) : prev ? allNotices.filter((n) => !seenN.has(n.id)) : [];
    const tables = new Map<string, string>();
    for (const k of kokuji) if (k.tableUrl && !known.has(`jp-caa:kokuji:${k.number}`)) tables.set(k.id, await opts.adapter.tableText(k.tableUrl)); // 실패는 던짐 → 상태를 넘기지 않음
    result.plan = planJpCaa({ kokuji, tables, notices, allNotices, items: opts.items, known, egovRecent, baseline: Boolean(since), now });
    state = { kokuji: allKokuji.map((k) => k.id), notices: allNotices.map((n) => n.id) };
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun && result.plan.docs.length) {
      const { error } = await opts.db.from(TABLE_DOCS).insert(result.plan.docs);
      if (error) {
        if (/source_check|violates check constraint/i.test(error.message)) {
          result.skipped = `출처 제약에 jp-caa 가 없음(migration 전): ${error.message}`;
          opts.log(`${JP_CAA_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw new Error(`소비자청 줄 저장 실패: ${error.message}`);
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
    state = null;
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const mode = opts.baseline ? `기준 등록(${opts.baseline.since} 이후)` : prev ? "매일" : "첫 실행(상태만)";
  const text = p
    ? `${mode}, 요청 ${result.calls}번, ${result.seconds}초, 고시 ${p.counts.kokuji}(우리 품목 ${p.counts.kokujiHits}), 통지 ${p.counts.notices}(우리 품목 ${p.counts.noticeHits}), 새 줄 ${p.docs.length}`
    : `요청 ${result.calls}번, 계획 없음`;
  const note = state && !result.errors.length ? caaNoteWithState(text, state) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${JP_CAA_SITE_KO} [${JP_CAA_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
