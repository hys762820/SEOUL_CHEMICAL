// 호주·뉴질랜드 식품기준청(FSANZ) 신청·제안·회람·관보 개정 감시(2026-12-10, 102단계). 06:30 해외 확인이 사이트들과 동시에 부른다.
//
// RSS 4개(신청·제안·회람·관보 개정)를 하루 1번씩, 조건부 요청(ETag·Last-Modified)으로 받는다 → 안 바뀐 날은 304(본문 없음).
// 맞춤(담당자 결정): 제목이 기본. 제목에 "food additive(s)"가 있는 신청·제안만 본문까지(RSS 본문, 상세는 열지 않음). "glucose oxidase"·"glucose syrup(s)"는 빼고 맞춘다.
//   이름은 우리 영어 이름(itemOverseasTerms "en") + EU 첨가물 이름 규칙(eu-food-additives.ts euNamesFor: 영국식 철자·복수형·묶음 이름) + CAS. 품목 번호에 고정하지 않는다.
// 줄(우리 품목에 걸린 번호만): 새 신청·제안 공개 / 회람 "Call for submissions"(의견 수렴, 마감일) / 회람 "Approval"(승인) / 관보 개정(관보 게재).
//   회람·관보에 나온 번호는 신청·제안 RSS 에서 걸린 번호(상태에 기억)이거나 그 줄 제목이 걸리면 줄. 열쇠 fsanz:<번호>@<단계> 로 번호+단계마다 한 번.
// 직원 계정(RSS 작성자)·신청 업체 이름은 읽는 단계에서 빼고 저장하지 않는다(본문은 맞춤에만 쓰고 저장하지 않음).
// 첫 실행: 지금 본 글·ETag 만 기억(줄 없음). 운영 1회 --baseline [--since=2026-01-01]: since 이후 게시 글을 "기준 등록" 줄(알림 없음)로.

import { timeLimitText } from "../_adapters/overseas/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FSANZ_FEED_KEYS, FSANZ_HOST, type FsanzFeedKey, type FsanzItem, type FsanzStage } from "../_adapters/overseas/au-fsanz/parse";
import { FsanzStopError } from "../_adapters/overseas/au-fsanz/real";
import type { FsanzAdapter, FsanzCond, FsanzFeedResult } from "../_adapters/overseas/au-fsanz/types";
import { FSANZ_KIND, FSANZ_LABEL, FSANZ_RUN_SOURCE, FSANZ_SITE_KO, FSANZ_SOURCE } from "./au-fsanz-view";
import { euNamesFor, normEn } from "./eu-food-additives";
import type { ListItem } from "./item-list";
import { itemOverseasTerms } from "./overseas-names";
import { loadLatestStateNote } from "./tw-trade";

export { FSANZ_SOURCE, FSANZ_SITE_KO, FSANZ_RUN_SOURCE } from "./au-fsanz-view";
const TABLE_DOCS = "regulation_overseas_docs";

// ---------- 맞춤 ----------

/** 맞추기 전에 빼는 말(담당자 결정: 효소·당 시럽 이름 속 glucose 는 포도당 품목이 아님) */
const NOISE = /\bglucose\s+oxidases?\b|\bglucose\s+syrups?\b/gi;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
/** 글자에 나오는 우리 품목: 영어 이름(EU 첨가물 이름 규칙 포함)·CAS, 단어 단위 */
export function fsanzItemHits(text: string, items: readonly ListItem[]): { no: number; terms: string[] }[] {
  const raw = text.replace(NOISE, " ");
  const norm = normEn(raw);
  const out: { no: number; terms: string[] }[] = [];
  for (const it of items) {
    const terms: string[] = [];
    for (const n of itemOverseasTerms(it, "en")) {
      if (n.trim().length < 4) continue;
      if (euNamesFor(n).some((v) => new RegExp(`(?<![\\p{L}\\p{N}-])${esc(v)}(?![\\p{L}\\p{N}-])`, "u").test(norm))) terms.push(n);
    }
    if (it.cas && new RegExp(`(?<![\\d-])${esc(String(it.cas))}(?![\\d-])`).test(raw)) terms.push(String(it.cas));
    if (terms.length) out.push({ no: it.no, terms: [...new Set(terms)] });
  }
  return out;
}
/** 신청·제안 글 하나의 맞춤: 제목 기본, 제목이 식품첨가물(food additive)이면 본문까지 */
export const isAdditiveTitle = (title: string) => /\bfood\s+additives?\b/i.test(title);
export function fsanzMatchItem(it: Pick<FsanzItem, "title" | "body">, items: readonly ListItem[]) {
  return fsanzItemHits(isAdditiveTitle(it.title) ? `${it.title} ${it.body}` : it.title, items);
}

// ---------- 상태 ----------

export type FsanzHit = { items: number[]; terms: string[]; title: string; url: string };
export type FsanzState = {
  cond: Partial<Record<FsanzFeedKey, FsanzCond>>;
  /** 이미 본 글(짧은 열쇠: 번호·NC424-26·AM253) */
  seen: Partial<Record<FsanzFeedKey, string[]>>;
  /** 우리 품목에 걸린 신청·제안 번호(회람·관보 번호 맞춤에 쓴다) */
  hits: Record<string, FsanzHit>;
};
const STATE_MARK = " | STATE:";
export function fsanzStateFromNote(note: string | null | undefined): FsanzState | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    return v && typeof v === "object" && v.seen ? { cond: v.cond ?? {}, seen: v.seen ?? {}, hits: v.hits ?? {} } : null;
  } catch {
    return null;
  }
}
export const fsanzNoteWithState = (text: string, s: FsanzState) => `${text}${STATE_MARK}${JSON.stringify(s)}`;
export const fsanzKey = (num: string, stage: string) => `fsanz:${num}@${stage}`;

// ---------- 계획 ----------

export type FsanzDocRow = {
  source: string;
  country: "AU";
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
export type FsanzPlan = { baseline: boolean; docs: FsanzDocRow[]; feeds: { key: FsanzFeedKey; status: string }[]; state: FsanzState };

const STAGE_KO: Record<string, string> = { open: "공개", consult: "의견 수렴", approval: "승인", gazette: "관보 게재" };
const absUrl = (u: string | null) => (!u ? null : u.startsWith("http") ? u : `https://${FSANZ_HOST}${u.startsWith("/") ? "" : "/"}${u}`);

/**
 * 계획(순수). results: 이번에 받은 RSS(304·실패 포함). prev 가 없고 baseline 도 아니면 첫 실행 → 기억만.
 * baseline(--baseline): since 이후 게시 글을 "기준 등록" 줄로(since 가 없으면 줄 없이 기억만).
 */
export function planFsanz(opts: {
  results: ReadonlyMap<FsanzFeedKey, FsanzFeedResult | Error>;
  prev: FsanzState | null;
  items: readonly ListItem[];
  known: ReadonlySet<string>;
  baseline: boolean;
  since?: string | null;
  now: string;
}): FsanzPlan {
  const nameOf = new Map(opts.items.map((i) => [i.no, i.nameKo]));
  const state: FsanzState = { cond: { ...(opts.prev?.cond ?? {}) }, seen: { ...(opts.prev?.seen ?? {}) }, hits: { ...(opts.prev?.hits ?? {}) } };
  const plan: FsanzPlan = { baseline: opts.baseline, docs: [], feeds: [], state };
  const made = new Set<string>();
  // 1) 신청·제안 RSS 로 걸린 번호를 먼저 기억(회람·관보 번호 맞춤에 쓴다)
  // 같은 번호의 글이 여럿(첨부 화면 등)이면 합친다. 이번 RSS 에 나온 번호는 이번 결과로 바꾼다(품목 이름이 바뀌어 더는 안 걸리면 지움)
  for (const key of ["applications", "proposals"] as const) {
    const r = opts.results.get(key);
    if (!r || r instanceof Error || r.notModified) continue;
    const found = new Map<string, FsanzHit | null>();
    for (const it of r.items) {
      if (!it.num) continue;
      const h = fsanzMatchItem(it, opts.items);
      const cur = found.get(it.num) ?? null;
      if (!h.length) {
        if (!found.has(it.num)) found.set(it.num, null);
        continue;
      }
      const isMain = it.title.match(/^\s*(?:Application|Proposal)?\s*[APM]\d{3,4}\s*[-–]/i); // 본 화면(번호 - 제목)을 제목·주소로
      found.set(it.num, {
        items: [...new Set([...(cur?.items ?? []), ...h.map((x) => x.no)])].sort((a, b) => a - b),
        terms: [...new Set([...(cur?.terms ?? []), ...h.flatMap((x) => x.terms)])],
        title: cur && !isMain ? cur.title : it.title,
        url: cur && !isMain ? cur.url : it.url,
      });
    }
    for (const [num, h] of found) {
      if (h) state.hits[num] = h;
      else delete state.hits[num];
    }
  }
  const isNew = (key: FsanzFeedKey, it: FsanzItem) =>
    opts.baseline ? Boolean(opts.since && it.published && it.published >= opts.since) : Boolean(opts.prev) && !(opts.prev?.seen[key] ?? []).includes(it.id);
  const push = (num: string, stage: string, hit: { items: number[]; terms: string[] }, d: { title: string; url: string; date: string | null; via?: string; deadline?: string | null }) => {
    const key = fsanzKey(num, stage);
    if (opts.known.has(key) || made.has(key)) return;
    made.add(key);
    const kind = stage === "open" ? (num.startsWith("A") ? FSANZ_KIND.openA : FSANZ_KIND.openP) : FSANZ_KIND[stage as "consult" | "approval" | "gazette"];
    plan.docs.push({
      source: FSANZ_SOURCE,
      country: "AU",
      doc_key: key,
      title: d.title,
      doc_type: kind,
      issuer: "Food Standards Australia New Zealand",
      published_on: d.date,
      effective_on: null,
      url: d.url,
      item_nos: hit.items,
      matched_terms: [...hit.terms, ...(opts.baseline ? [FSANZ_LABEL.baseline] : [])],
      summary: [
        `번호: ${num} (${num.startsWith("A") ? "신청" : "제안"})`,
        `단계: ${STAGE_KO[stage]}`,
        `날짜: ${d.date ?? "표시 없음"}${d.via ? ` (${d.via})` : ""}`,
        ...(d.deadline ? [`의견 마감: ${d.deadline}`] : []),
        `걸린 품목: ${hit.items.map((n) => nameOf.get(n) ?? `${n}번`).join(", ")} (${hit.terms.join(", ")})`,
      ].join("\n"),
      first_seen_at: opts.baseline && d.date ? new Date(`${d.date}T09:00:00+09:00`).toISOString() : opts.now,
      last_seen_at: opts.now,
    });
  };
  for (const key of FSANZ_FEED_KEYS) {
    const r = opts.results.get(key);
    if (!r || r instanceof Error) {
      plan.feeds.push({ key, status: `받지 못함${r instanceof Error ? `: ${r.message.slice(0, 120)}` : ""}` });
      continue;
    }
    state.cond[key] = r.cond;
    if (r.notModified) {
      plan.feeds.push({ key, status: "안 바뀜(304)" });
      continue;
    }
    const fresh = r.items.filter((it) => isNew(key, it));
    plan.feeds.push({ key, status: `${r.items.length}건${opts.prev || opts.baseline ? `, 새 글 ${fresh.length}` : ", 처음 기억"}` });
    for (const it of fresh) {
      if (key === "applications" || key === "proposals") {
        const h = it.num ? state.hits[it.num] : undefined;
        if (it.num && h) push(it.num, "open", h, { title: it.title, url: it.url, date: it.published });
        continue;
      }
      for (const ref of it.refs) {
        const stage: FsanzStage = ref.stage;
        if (stage !== "consult" && stage !== "approval" && stage !== "gazette") continue;
        const h = state.hits[ref.num] ?? (() => {
          const m = fsanzItemHits(ref.title, opts.items);
          return m.length ? { items: m.map((x) => x.no), terms: [...new Set(m.flatMap((x) => x.terms))], title: ref.title, url: absUrl(ref.url) ?? it.url } : undefined;
        })();
        if (!h) continue;
        push(ref.num, stage, h, { title: h.title || ref.title, url: absUrl(ref.url) ?? h.url ?? it.url, date: it.published, via: it.title, deadline: ref.deadline });
      }
    }
    state.seen[key] = r.items.map((it) => it.id);
  }
  return plan;
}

// ---------- 읽기·저장·실행 ----------

async function loadKnownKeys(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", FSANZ_SOURCE).limit(5000);
  if (error) throw new Error(`FSANZ 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}

export type FsanzRunResult = { skipped: string | null; calls: number; seconds: number; plan: FsanzPlan | null; errors: string[] };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 한 번 실행: RSS 4번(조건부) → 계획 → (dry-run 이 아니면) 저장 + 상태를 실행 기록에. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀 */
export async function runFsanzCheck(opts: {
  db: SupabaseClient;
  adapter: FsanzAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  /** 운영 1회용(run-au-fsanz.mjs --baseline): 지난 상태와 상관없이 RSS 를 모두 새로 받아(조건부 없음) since 이후 글을 기준 등록 줄로 + 지금 상태 기억 */
  baseline?: boolean;
  since?: string | null;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<FsanzRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: FsanzRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  try {
    const [stored, known] = await Promise.all([loadLatestStateNote(opts.db, FSANZ_RUN_SOURCE), loadKnownKeys(opts.db)]);
    const prev = fsanzStateFromNote(stored[0]?.note);
    const results = new Map<FsanzFeedKey, FsanzFeedResult | Error>();
    for (const key of FSANZ_FEED_KEYS) {
      try {
        // 기준 등록은 본문이 있어야 해서 조건부 요청을 붙이지 않는다
        results.set(key, await opts.adapter.feed(key, opts.baseline ? null : (prev?.cond[key] ?? null)));
      } catch (e) {
        results.set(key, e instanceof Error ? e : new Error(String(e)));
        result.errors.push(`${key}: ${errText(e)}`);
        if (e instanceof FsanzStopError) break; // 막혔으면 오늘은 더 묻지 않는다
      }
    }
    // 매일: 받은 RSS 가 304 면 그 RSS 의 글·열쇠는 지난 상태 그대로
    result.plan = planFsanz({ results, prev, items: opts.items, known, baseline: Boolean(opts.baseline), since: opts.since ?? null, now });
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun && result.plan.docs.length) {
      const { error } = await opts.db.from(TABLE_DOCS).insert(result.plan.docs);
      if (error) {
        if (/source_check|violates check constraint/i.test(error.message)) {
          result.skipped = `출처 제약에 au-fsanz 가 없음(migration 전): ${error.message}`;
          opts.log(`${FSANZ_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw new Error(`FSANZ 줄 저장 실패: ${error.message}`);
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const text = p
    ? `${p.baseline ? "기준 등록" : "매일"}, 요청 ${result.calls}번, ${result.seconds}초, ${p.feeds.map((f) => `${f.key} ${f.status}`).join(" / ")}, 걸린 번호 ${Object.keys(p.state.hits).length}, 새 줄 ${p.docs.length}`
    : `요청 ${result.calls}번, 계획 없음`;
  const note = p && !late ? fsanzNoteWithState(text, p.state) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${FSANZ_SITE_KO} [${FSANZ_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
