// EU 집행위 식품·사료 포털 식품첨가물 DB 감시(2026-12-10, 98단계). 06:30 해외 확인이 사이트들과 동시에 부른다.
//
// - 받는 날(담당자 결정): 월요일(서울) 06:30 에 전체 목록 1요청 + 식품 분류 이름 목록 1요청. 다른 요일은 요청하지 않는다. 실패하면 상태에 retry 를 남겨 다음 날 다시(받기 상한 120초).
//   지난번 받은 지 7일이 넘어도 받는다(월요일을 놓친 경우). 첫 실행은 월요일까지 기다리고, --baseline 은 요일과 상관없이 받는다.
// - 맞추기(담당자 결정): DB 에 CAS 칸이 없어 영어 이름으로만. 우리 영어 이름(itemOverseasTerms "en") → EU 이름 규칙(EN_ADDITIVE_RULES: 영국식 철자·묶음 이름·복수형).
//   품목 번호에 고정하지 않아 추가 품목도 같은 규칙으로 찾는다.
// - 기억: 우리 E번호와 그 E번호가 속한 그룹(memberOfFADGroup)의 사용 조건 → regulation_overseas_measures(source eu-food-additives)
//   → 품목 상세 '현재 적용 규제' "EU 식품첨가물 E 524 허용(식품 분류 7개)" / "EU 식품첨가물 그룹 조건(Group I)(식품 분류 N개)".
// - 바뀐 날만 줄: 사용 조건 칸(식품 분류·제한값·단위·각주·근거 규정)만으로 만든 지문이 바뀐 E번호·그룹(전체 수정일은 쓰지 않음, 담당자 결정).
//   예전 조건 줄은 상태 note 에 기억해 두고 바뀐 줄(빠짐·추가)을 상세에 보여 준다. 올해 이력은 기준 등록(지금 조건 기억)만.
// - eu-cellar 연결(담당자 결정): 바뀐 조건의 근거 규정 번호 → CELEX 가 eu-cellar 저장 줄에 있으면 상세에 링크 + "같은 개정(EU 관보)" → 참고(메일 한 번).

import { FOUND_DATE } from "./overseas-dates";
import { timeLimitText } from "../_adapters/overseas/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { conditionLine, displayLine, eufaDetailScreen, regulationOfTitle } from "../_adapters/overseas/eu-food-additives/parse";
import type { EufaAdapter, EufaItem } from "../_adapters/overseas/eu-food-additives/types";
import type { ListItem } from "./item-list";
import { fingerprint } from "./jp-maff";
import { itemOverseasTerms } from "./overseas-names";
import { loadLatestStateNote } from "./tw-trade";
import { EUFA_KIND, EUFA_LABEL, EUFA_RUN_SOURCE, EUFA_SITE_KO, EUFA_SOURCE, eufaCategoryIds, eufaCategoryNames, eufaCategorySummary } from "./eu-food-additives-view";

export { EUFA_SOURCE, EUFA_SITE_KO, EUFA_RUN_SOURCE } from "./eu-food-additives-view";
const TABLE_DOCS = "regulation_overseas_docs";
const TABLE_MEASURES = "regulation_overseas_measures";

/** 이름 비교용: 소문자, 영국식 철자(sulphite·sulphate·sulphur), d-/l- 빼기, carboxymethyl → carboxy methyl, 줄표·띄어쓰기 하나로 */
export const normEn = (s: string) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/sulfite/g, "sulphite")
    .replace(/sulfate/g, "sulphate")
    .replace(/sulfur/g, "sulphur")
    .replace(/(^|\s)[dl]-/g, "$1")
    .replace(/carboxymethyl/g, "carboxy methyl")
    .replace(/[–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** 우리 영어 이름(normEn) → EU 첨가물 이름(묶음 이름 등). 복수형("+s")은 따로 규칙으로 */
export const EN_ADDITIVE_RULES: Readonly<Record<string, readonly string[]>> = {
  "sodium bicarbonate": ["sodium carbonates"],
  "sodium hydrogen carbonate": ["sodium carbonates"],
  "sodium tripolyphosphate": ["triphosphates"],
  "pentasodium triphosphate": ["triphosphates"],
  "monobasic potassium phosphate": ["potassium phosphates"],
  "potassium dihydrogen orthophosphate": ["potassium phosphates"],
  "phosphoric acid monopotassium salt": ["potassium phosphates"],
};
/** 묶음 이름으로 연결한 품목의 상세 안내(우리 영어 이름 normEn → 한 줄, 2026-12-10 담당자 결정) */
export const EN_ADDITIVE_NOTES: Readonly<Record<string, string>> = {
  "sodium bicarbonate": "EU DB에서 E 500(ii) 개별 조건이 없어 E 500 탄산나트륨류 조건으로 보여 줌",
  "sodium hydrogen carbonate": "EU DB에서 E 500(ii) 개별 조건이 없어 E 500 탄산나트륨류 조건으로 보여 줌",
};
/** 품목의 안내 한 줄(영어 이름 중 EN_ADDITIVE_NOTES 에 있는 것) */
export const itemNoteOf = (it: ListItem) => itemOverseasTerms(it, "en").map((n) => EN_ADDITIVE_NOTES[normEn(n)]).find(Boolean) ?? null;
/** 우리 이름 하나 → 맞춰 볼 EU 이름들(그대로·규칙·복수형) */
export const euNamesFor = (n: string): string[] => {
  const k = normEn(n);
  return [...new Set([k, `${k}s`, ...(EN_ADDITIVE_RULES[k] ?? []).map(normEn)])];
};

/** DB 첨가물(그룹 아님) 하나의 이름들: displayName(쉼표로 나눈 것 포함)·identifyingName·synonyms */
const dbNames = (x: EufaItem) => [...new Set([x.name, ...x.name.split(","), x.identifyingName, ...x.synonyms].map(normEn).filter(Boolean))];

/** 품목 → 우리 E번호(첨가물 code)들 */
export function matchItems(list: readonly EufaItem[], items: readonly ListItem[]): Map<number, string[]> {
  const subs = list.filter((x) => x.type === "substance" && x.eNumber);
  const out = new Map<number, string[]>();
  for (const it of items) {
    const want = new Set(itemOverseasTerms(it, "en").flatMap(euNamesFor));
    const codes = subs.filter((x) => dbNames(x).some((n) => want.has(n))).map((x) => x.code);
    if (codes.length) out.set(it.no, codes);
  }
  return out;
}

/** 기억할 첨가물·그룹: code → {종류, 이름, 걸린 품목} */
export type Tracked = { code: string; kind: "own" | "group"; label: string; itemNos: number[]; lines: string[]; fp: string; categories: number; regulations: string[] };
export function trackedOf(list: readonly EufaItem[], items: readonly ListItem[]): Tracked[] {
  const byCode = new Map(list.map((x) => [x.code, x]));
  const legs = new Map(list.flatMap((x) => x.legislations.map((l) => [l.id, l.title] as const)));
  const legTitle = (id: string) => legs.get(id) ?? "";
  const m = matchItems(list, items);
  const acc = new Map<string, { kind: "own" | "group"; itemNos: Set<number> }>();
  const add = (code: string, kind: "own" | "group", no: number) => {
    const a = acc.get(code) ?? { kind, itemNos: new Set<number>() };
    if (kind === "own") a.kind = "own";
    a.itemNos.add(no);
    acc.set(code, a);
  };
  for (const [no, codes] of m)
    for (const c of codes) {
      add(c, "own", no);
      for (const g of byCode.get(c)?.memberOf ?? []) if (byCode.get(g)?.type === "group") add(g, "group", no);
    }
  return [...acc.entries()]
    .map(([code, a]) => {
      const x = byCode.get(code)!;
      const lines = [...new Set(x.conditions.map((c) => conditionLine(c, legTitle)))].sort();
      const regs = [...new Set(x.conditions.map((c) => regulationOfTitle(legTitle(c.legislationId))?.celex).filter((v): v is string => Boolean(v)))];
      return {
        code,
        kind: a.kind,
        label: a.kind === "group" ? `그룹 조건(${x.eNumber || x.name})` : `${x.eNumber} ${x.name}`,
        itemNos: [...a.itemNos].sort((p, q) => p - q),
        lines,
        fp: fingerprint(lines.join("\n")),
        categories: new Set(x.conditions.map((c) => c.categoryId)).size,
        regulations: regs,
      };
    })
    .sort((p, q) => (p.kind === q.kind ? p.label.localeCompare(q.label) : p.kind === "own" ? -1 : 1));
}

// ---------- 상태 ----------

/** cats = 우리 조건 줄에 나오는 분류 id → "번호 영어 이름"(화면에만, 지문에는 쓰지 않음) */
export type EufaState = { fetchedOn: string | null; retry: boolean; fps: Record<string, string>; lines: Record<string, string[]>; cats?: Record<string, string> };
const STATE_MARK = " | STATE:";
export function eufaStateFromNote(note: string | null | undefined): EufaState | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    if (!v || typeof v.fps !== "object") return null;
    return { fetchedOn: v.fetchedOn ?? null, retry: Boolean(v.retry), fps: v.fps ?? {}, lines: v.lines ?? {}, cats: v.cats ?? {} };
  } catch {
    return null;
  }
}
export const eufaNoteWithState = (text: string, s: EufaState) => `${text}${STATE_MARK}${JSON.stringify(s)}`;

const seoulDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
const isSeoulMonday = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", weekday: "short" }).format(d) === "Mon";
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
/** 오늘 받을지: --baseline, 지난번 실패(retry), 월요일(오늘 아직 안 받음), 지난번 받은 지 7일 넘음 */
export function shouldFetch(prev: EufaState | null, now: Date, baseline: boolean): boolean {
  if (baseline) return true;
  const today = seoulDay(now);
  if (prev?.retry) return true;
  if (isSeoulMonday(now) && prev?.fetchedOn !== today) return true;
  return Boolean(prev?.fetchedOn && daysBetween(prev.fetchedOn, today) >= 7);
}

// ---------- 계획 ----------

export type EufaMeasureRow = {
  id?: number;
  source: "eu-food-additives";
  hs6: string;
  origin: string;
  measure_type: string; // "식품첨가물 허용" / "그룹 조건"
  measure_name: string; // "E 524 Sodium hydroxide" / "그룹 조건(Group I)"
  measure_origin: string; // policyItemCode
  goods_desc: string; // "식품 분류 7개"
  regulation_id: string; // policyItemCode(같은 줄 열쇠가 조건 수와 상관없이 그대로이게)
  celex: string;
  rate: string;
  start_on: null;
  end_on: null;
  is_active: boolean;
  first_seen_at?: string;
  last_seen_at: string;
};
export type EufaDocRow = {
  source: string;
  country: "EU";
  doc_key: string;
  title: string;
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
export type EufaPlan = { docs: EufaDocRow[]; measureInserts: EufaMeasureRow[]; measureUpdates: { id: number; cols: Partial<EufaMeasureRow> }[]; tracked: Tracked[] };

/** 계획(순수). memoryOnly = 첫 실행·--baseline(기억만, 줄 없음) */
export function planEufa(opts: {
  tracked: readonly Tracked[];
  prev: EufaState | null;
  measures: readonly EufaMeasureRow[];
  items: readonly ListItem[];
  known: ReadonlySet<string>;
  cellar: ReadonlyMap<string, { title: string; url: string }>; // CELEX → eu-cellar 줄
  /** 분류 id → "번호 영어 이름"(화면에만) */
  cats: Readonly<Record<string, string>>;
  memoryOnly: boolean;
  now: string;
}): EufaPlan {
  const plan: EufaPlan = { docs: [], measureInserts: [], measureUpdates: [], tracked: [...opts.tracked] };
  const today = seoulDay(new Date(opts.now));
  const hsOf = new Map(opts.items.map((i) => [i.no, String(i.hs6 ?? "").replace(/\D/g, "")]));
  const itemOf = new Map(opts.items.map((i) => [i.no, i]));
  const shown = (l: string) => displayLine(l, opts.cats);
  /** '현재 적용 규제'의 분류 글: "식품 분류 7개: 1.4 …, 2.1 … 외 5개"(앞 2개만, 이름 40자, eufaCategorySummary). 전체 목록은 품목 상세 펼침(overseas-screen.ts) */
  const catsText = (t: Tracked) => {
    if (!t.lines.length) return t.kind === "own" ? "개별 조건 없음, 그룹 조건 적용" : "조건 없음";
    return eufaCategorySummary(t.categories, eufaCategoryNames(eufaCategoryIds(t.lines), opts.cats));
  };
  const stored = new Map(opts.measures.map((m) => [`${m.hs6}|${m.regulation_id}`, m]));
  const seen = new Set<string>();
  for (const t of opts.tracked)
    for (const no of t.itemNos) {
      const hs6 = hsOf.get(no) ?? "";
      const k = `${hs6}|${t.code}`;
      seen.add(k);
      const row: EufaMeasureRow = {
        source: "eu-food-additives",
        hs6,
        origin: "-",
        measure_type: t.kind === "group" ? "그룹 조건" : "식품첨가물 허용",
        measure_name: t.label,
        measure_origin: t.code,
        // 품목 안내(E 500 으로 연결한 탄산수소나트륨 등)는 그 품목 줄에만
        goods_desc: [catsText(t), t.kind === "own" ? itemNoteOf(itemOf.get(no)!) : null].filter(Boolean).join(" · ").slice(0, 300),
        regulation_id: t.code,
        celex: "",
        rate: "",
        start_on: null,
        end_on: null,
        is_active: true,
        last_seen_at: opts.now,
      };
      const before = stored.get(k);
      if (!before) plan.measureInserts.push({ ...row, first_seen_at: opts.now });
      else plan.measureUpdates.push({ id: before.id!, cols: { measure_name: row.measure_name, measure_type: row.measure_type, goods_desc: row.goods_desc, is_active: true, last_seen_at: opts.now } });
    }
  for (const [k, m] of stored) if (!seen.has(k) && m.is_active) plan.measureUpdates.push({ id: m.id!, cols: { is_active: false, last_seen_at: opts.now } });

  if (opts.memoryOnly || !opts.prev) return plan;
  for (const t of opts.tracked) {
    const before = opts.prev.fps[t.code];
    if (!before || before === t.fp) continue; // 처음 기억하는 것(새로 걸린 품목 등)은 줄 없음
    // 예전 기억의 빈 자리 조건 줄("식품 분류 ", 2026-12-10 첫 기준)은 지금 버리므로 비교에서도 뺀다
    const old = new Set((opts.prev.lines[t.code] ?? []).filter((l) => !/^식품 분류 ?$/.test(l)));
    const now = new Set(t.lines);
    const removed = [...old].filter((l) => !now.has(l));
    const added = t.lines.filter((l) => !old.has(l));
    if (!removed.length && !added.length) continue; // 줄 글은 그대로(지문만 바뀜) → 줄 없음, 지문은 새로 기억
    const regs = [...new Set([...removed, ...added].map((l) => l.match(/근거 (\S+)/)?.[1]).filter(Boolean))];
    const same = t.regulations.map((c) => opts.cellar.get(c)).filter((v): v is { title: string; url: string } => Boolean(v));
    const key = `eufa:${t.code}@${t.fp}`;
    if (opts.known.has(key)) continue;
    plan.docs.push({
      source: EUFA_SOURCE,
      country: "EU",
      doc_key: key,
      title: t.label,
      doc_type: EUFA_KIND.changed,
      issuer: "European Commission",
      published_on: today,
      date_basis: FOUND_DATE,
      effective_on: null,
      url: eufaDetailScreen(t.code),
      item_nos: t.itemNos,
      matched_terms: [t.kind === "group" ? "그룹 조건" : "식품첨가물", ...(same.length ? [EUFA_LABEL.sameCase] : [])],
      summary: [
        `첨가물: ${t.label}`,
        `구분: ${t.kind === "group" ? "그룹 조건(이 그룹에 속한 우리 품목 첨가물에 함께 적용)" : "이 첨가물의 사용 조건"}`,
        `식품 분류: ${t.categories}개`,
        ...(t.kind === "own" ? [...new Set(t.itemNos.map((no) => itemNoteOf(itemOf.get(no)!)).filter(Boolean))] : []),
        ...removed.map((l) => `빠진 조건: ${displayLine(l, { ...(opts.prev?.cats ?? {}), ...opts.cats })}`),
        ...added.map((l) => `새 조건: ${shown(l)}`),
        regs.length ? `바뀐 조건의 근거 규정: ${regs.join(", ")}` : "",
        ...same.map((c) => `같은 개정(EU 관보): ${c.title} (${c.url})`),
      ]
        .filter(Boolean)
        .join("\n"),
      first_seen_at: opts.now,
      last_seen_at: opts.now,
    });
  }
  return plan;
}

// ---------- 읽기·저장·실행 ----------

async function loadKnown(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", EUFA_SOURCE).limit(10_000);
  if (error) throw new Error(`EU 식품첨가물 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
async function loadMeasures(db: SupabaseClient): Promise<EufaMeasureRow[]> {
  const { data, error } = await db.from(TABLE_MEASURES).select("id, source, hs6, origin, measure_type, measure_name, measure_origin, goods_desc, regulation_id, celex, rate, start_on, end_on, is_active, last_seen_at").eq("source", EUFA_SOURCE);
  if (error) throw new Error(`EU 식품첨가물 기억 읽기 실패: ${error.message}`);
  return (data ?? []) as unknown as EufaMeasureRow[];
}
/** eu-cellar 저장 줄(CELEX → 제목·주소). 읽기 실패면 없음 */
async function loadCellar(db: SupabaseClient, celex: readonly string[]): Promise<Map<string, { title: string; url: string }>> {
  if (!celex.length) return new Map();
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key, title, url").eq("source", "eu-cellar").in("doc_key", [...celex]);
  return error ? new Map() : new Map((data ?? []).map((r) => [String(r.doc_key), { title: String(r.title), url: String(r.url) }]));
}

export class EufaMigrationMissingError extends Error {}
export async function saveEufaPlan(db: SupabaseClient, plan: EufaPlan): Promise<void> {
  const check = (msg: string) => {
    if (/source_check|violates check constraint/i.test(msg)) throw new EufaMigrationMissingError(`출처 제약에 eu-food-additives 가 없음(migration 전): ${msg}`);
  };
  if (plan.docs.length) {
    const { error } = await db.from(TABLE_DOCS).insert(plan.docs);
    if (error) {
      check(error.message);
      throw new Error(`EU 식품첨가물 줄 저장 실패: ${error.message}`);
    }
  }
  if (plan.measureInserts.length) {
    const { error } = await db.from(TABLE_MEASURES).insert(plan.measureInserts);
    if (error) {
      check(error.message);
      throw new Error(`EU 식품첨가물 기억 저장 실패: ${error.message}`);
    }
  }
  for (const u of plan.measureUpdates) {
    const { error } = await db.from(TABLE_MEASURES).update(u.cols).eq("id", u.id);
    if (error) throw new Error(`EU 식품첨가물 기억 고침 실패: ${error.message}`);
  }
}

/** cats = 이번에 기억한 분류 이름(dry-run 화면 예시용) */
export type EufaRunResult = { skipped: string | null; fetched: boolean; calls: number; seconds: number; plan: EufaPlan | null; errors: string[]; cats: Record<string, string> };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/**
 * 한 번 실행. 받는 날이 아니면 요청·기록 없이 끝(로그 한 줄). baseline = 요일과 상관없이 받아 지금 조건을 기억(줄 없음).
 * 실패하면 지난 지문은 그대로 두고 retry 를 남겨 다음 날 다시. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀.
 */
export async function runEufaCheck(opts: {
  db: SupabaseClient;
  adapter: EufaAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  baseline?: boolean;
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<EufaRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: EufaRunResult = { skipped: null, fetched: false, calls: 0, seconds: 0, plan: null, errors: [], cats: {} };
  let prev: EufaState | null = null;
  let state: EufaState | null = null;
  try {
    prev = eufaStateFromNote((await loadLatestStateNote(opts.db, EUFA_RUN_SOURCE))[0]?.note);
    if (!shouldFetch(prev, startedAt, Boolean(opts.baseline))) {
      opts.log(`${EUFA_SITE_KO} [${EUFA_SOURCE}] 오늘은 받는 날이 아님(월요일·지난번 받은 지 7일·실패 다음 날만), 요청 0번`);
      return result;
    }
    const [known, measures] = await Promise.all([loadKnown(opts.db), loadMeasures(opts.db)]);
    result.fetched = true;
    const list = await opts.adapter.list();
    const tracked = trackedOf(list, opts.items);
    // 분류 이름(화면에만): 받기 실패면 지난번 이름으로, 그것도 없으면 "이름 확인 안 됨"
    let cats: Record<string, string> = prev?.cats ?? {};
    try {
      const all = await opts.adapter.categories();
      const used = new Set(tracked.flatMap((t) => eufaCategoryIds(t.lines)));
      cats = { ...cats, ...Object.fromEntries(Object.entries(all).filter(([id]) => used.has(id))) };
    } catch (e) {
      opts.log(`${EUFA_SITE_KO}: 식품 분류 이름 목록을 받지 못함(이름만 지난번 것으로) — ${errText(e)}`);
    }
    const cellar = await loadCellar(opts.db, [...new Set(tracked.flatMap((t) => t.regulations))]);
    result.cats = cats;
    const memoryOnly = Boolean(opts.baseline) || !prev?.fetchedOn;
    result.plan = planEufa({ tracked, prev, measures, items: opts.items, known, cellar, cats, memoryOnly, now });
    state = { fetchedOn: seoulDay(startedAt), retry: false, fps: Object.fromEntries(tracked.map((t) => [t.code, t.fp])), lines: Object.fromEntries(tracked.map((t) => [t.code, t.lines])), cats };
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun) {
      try {
        await saveEufaPlan(opts.db, result.plan);
      } catch (e) {
        if (e instanceof EufaMigrationMissingError) {
          result.skipped = e.message;
          opts.log(`${EUFA_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw e;
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
    // 지난 지문은 그대로, 다음 날 다시
    state = { fetchedOn: prev?.fetchedOn ?? null, retry: true, fps: prev?.fps ?? {}, lines: prev?.lines ?? {}, cats: prev?.cats ?? {} };
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const mode = opts.baseline ? "기준 등록(지금 조건 기억)" : prev?.fetchedOn ? "주간" : "첫 실행(기억만)";
  const text = p
    ? `${mode}, 요청 ${result.calls}번, ${result.seconds}초, 우리 E번호 ${p.tracked.filter((t) => t.kind === "own").length}·그룹 ${p.tracked.filter((t) => t.kind === "group").length}, ` +
      `기억 +${p.measureInserts.length}·고침 ${p.measureUpdates.length}, 새 줄 ${p.docs.length}`
    : `요청 ${result.calls}번, 계획 없음(다음 날 다시)`;
  const note = state && !late ? eufaNoteWithState(text, state) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${EUFA_SITE_KO} [${EUFA_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
