// 대만 環境部化學物質管理署(cha.gov.tw)·環境部 法規(oaout.moenv.gov.tw) 감시(2026-12-10, 96단계). 06:30 해외 확인이 사이트들과 동시에 부른다.
//
// 1. 지정·실질 공고(주 출처, 담당자 결정): oaout 실질 법규·행정규칙 목록(LawType=08) 1쪽(최근 6개월). 처음 보는 줄만.
//    제목이 「列管毒性/關注化學物質及其運作管理事項」 개정이거나 독성·관심화학물질 지정 공고이면 관련 품목 "화학물질 전반"으로 저장(상세 "대상 물질은 원문 첨부에서 확인").
//    그 밖의 화학 공고는 제목에 우리 품목 CAS·번체 이름이 있을 때만.
// 2. 소식(보조): cha lp-91(독성)·lp-492(관심) 처음 보는 줄만. 두 목록은 지정 소식 모음이라 줄마다 지정 소식("화학물질 전반"·품목이 걸리면 그 품목).
//    날짜: lp-492 는 목록 날짜, lp-91 은 cha 상세(cp-)의 資料發布日期(목록 날짜는 사이트 갱신일, 다른 사이트 소식은 열지 않고 찾은 날).
//    같은 지정을 환경부 공고(1)로 30일 안에 이미 알렸으면 "같은 건(환경부 공고)" → 참고(메일 한 번), 상세에 서로 링크.
// 3. 초안 예고: oaout LawType=12 1쪽(환경부 전체 초안). 지정 공고 말이거나 우리 품목이 있을 때만 "대만 화학물질 규칙 초안".
// 4. 57종 식품안전 우려 화학물질(lp-338): 우리 품목 줄(CAS 우선, CAS 가 없는 줄만 번체 이름, 앞 글자 亞·次·過·高 등은 제외)을
//    regulation_overseas_measures(source tw-cha)에 기억 → 품목 상세 '현재 적용 규제' "대만: 식품안전 우려 물질(식품첨가물 관리)".
//    변경 줄은 우리 품목 줄의 추가·삭제·지문 바뀜만(지문 = 標題·CAS·管理現況·主要用途·誤用情形, 상태 note).
// - 첫 실행(상태 없음)은 57종 기억 + 상태만. 올해 이력(--baseline)은 oaout 법규 검색(毒性及關注化學物質管理, 1월부터) + 위 목록 → 기준 등록(알림 없음).
// - 상태는 실행 기록 note "STATE:" 중 STATE 가 있는 최신 1개(tw-trade loadLatestStateNote). 실패한 날은 상태를 넘기지 않는다.

import { FOUND_DATE } from "./overseas-dates";
import { timeLimitText } from "../_adapters/overseas/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChaNotice, FoodRiskRow, TwChaAdapter } from "../_adapters/overseas/tw-cha/types";
import type { ListItem } from "./item-list";
import { fingerprint } from "./jp-maff";
import { loadLatestStateNote, twItemTerms, twMojLinks } from "./tw-trade";
import { TW_CHA_FOOD_RISK_PAGE, TW_CHA_LABEL, TW_CHA_SITE_KO, TW_CHA_SOURCE } from "./tw-cha-view";

export { TW_CHA_SOURCE, TW_CHA_SITE_KO } from "./tw-cha-view";
export const TW_CHA_RUN_SOURCE = "regulation-overseas-tw-cha";
const TABLE_DOCS = "regulation_overseas_docs";
const TABLE_MEASURES = "regulation_overseas_measures";

export const TW_CHA_KIND = {
  toxic: "대만 독성화학물질 지정",
  concern: "대만 관심화학물질 지정",
  notice: "대만 화학물질 공고",
  draft: "대만 화학물질 규칙 초안",
  foodRisk: "대만 식품안전 우려 물질 목록 변경",
} as const;

/** 독성·관심화학물질 지정·운영관리사항 공고(품목 이름이 없어도 "화학물질 전반"으로 남김) */
const DESIGNATION =
  /列管(毒性|關注)化學物質|(毒性|關注)化學物質及其運作管理事項|(新增|增列|公告|指定)[^「」，。、]{0,10}(為|列管)?(毒性|關注)化學物質|為毒化物|列管[^「」，。、]{0,6}毒化物/;
export const isDesignation = (title: string) => DESIGNATION.test(title);
/** 지정 공고의 종류: 관심만 있으면 관심, 아니면 독성 */
export const designationKind = (title: string, hint?: "toxic" | "concern") =>
  /關注化學物質/.test(title) && !/毒性化學物質|毒化物/.test(title) ? TW_CHA_KIND.concern : hint === "concern" && !/毒性/.test(title) ? TW_CHA_KIND.concern : TW_CHA_KIND.toxic;

/** 번체 이름 앞에 이 글자가 붙으면 다른 물질(亞硝酸鉀 ≠ 硝酸鉀) */
const NAME_GUARD = /[亞次過高偏焦重]/;
const CAS_RE = /\b\d{2,7}-\d{2}-\d\b/g;

/**
 * 우리 품목 맞추기(CAS 우선). casList 가 주어지면(57종 목록 줄) CAS 로만 맞추고, 비었을 때만 번체 이름.
 * 이름은 긴 것부터, 맞은 자리는 가리고, 바로 앞 글자가 亞·次·過·高 등이면 맞지 않음으로 본다.
 */
export function chaMatch(text: string, items: readonly ListItem[], casList?: readonly string[]): { itemNos: number[]; names: string[]; cas: string[] } {
  const casIn = casList ?? [...new Set(text.match(CAS_RE) ?? [])];
  const byCas = items.filter((i) => i.cas && casIn.includes(i.cas.trim()));
  if (byCas.length || (casList && casList.length)) return { itemNos: byCas.map((i) => i.no).sort((a, b) => a - b), names: [], cas: byCas.map((i) => i.cas) };
  const { terms } = twItemTerms(items);
  const all = terms.flatMap((t) => t.names.map((n) => ({ no: t.no, n }))).sort((a, b) => b.n.length - a.n.length);
  let rest = text;
  const hit = new Set<number>();
  const names: string[] = [];
  for (const { no, n } of all) {
    if (!n) continue;
    let at = rest.indexOf(n);
    let ok = false;
    while (at >= 0) {
      if (!(at > 0 && NAME_GUARD.test(rest[at - 1]))) ok = true;
      at = rest.indexOf(n, at + n.length);
    }
    if (!ok) continue;
    hit.add(no);
    names.push(n);
    rest = rest.split(n).join("□".repeat(n.length));
  }
  return { itemNos: [...hit].sort((a, b) => a - b), names, cas: [] };
}

// ---------- 문서 줄 ----------

export type ChaDocRow = {
  source: string;
  country: "TW";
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
export type ChaMeasureRow = {
  id?: number;
  source: "tw-cha";
  hs6: string;
  origin: string;
  measure_type: string;
  measure_name: string;
  measure_origin: string;
  goods_desc: string;
  regulation_id: string;
  celex: string;
  rate: string;
  start_on: null;
  end_on: null;
  is_active: boolean;
  first_seen_at?: string;
  last_seen_at: string;
};
export const FOOD_RISK_MEASURE = "식품안전 우려 물질";
export const FOOD_RISK_LIST_NAME = "57種具食安風險疑慮化學物質";

/** 57종 목록 우리 품목 줄(품목마다 하나) */
export function foodRiskOurs(rows: readonly FoodRiskRow[], items: readonly ListItem[]): { no: number; row: FoodRiskRow; fp: string }[] {
  const out: { no: number; row: FoodRiskRow; fp: string }[] = [];
  for (const row of rows) {
    const m = chaMatch(row.title, items, row.cas);
    for (const no of m.itemNos)
      if (!out.some((o) => o.no === no)) out.push({ no, row, fp: fingerprint([row.title, row.cas.join(","), row.management, row.use, row.misuse].join("|")) });
  }
  return out.sort((a, b) => a.no - b.no);
}

export type ChaState = { rules: string[]; drafts: string[]; news: string[]; food: Record<string, string>; foodCount: number };
const STATE_MARK = " | STATE:";
export function chaStateFromNote(note: string | null | undefined): ChaState | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    if (!v || !Array.isArray(v.rules)) return null;
    return { rules: v.rules.map(String), drafts: (v.drafts ?? []).map(String), news: (v.news ?? []).map(String), food: v.food ?? {}, foodCount: Number(v.foodCount ?? 0) };
  } catch {
    return null;
  }
}
export const chaNoteWithState = (text: string, s: ChaState) => `${text}${STATE_MARK}${JSON.stringify(s)}`;

export type ChaPlan = {
  docs: ChaDocRow[];
  measureInserts: ChaMeasureRow[];
  measureUpdates: { id: number; cols: Partial<ChaMeasureRow> }[];
  counts: { rules: number; drafts: number; news: number; food: number; foodOurs: number };
};
type NewsRow = ChaNotice & { kind: "toxic" | "concern"; publishedOn: string | null };

/** 계획(순수). baseline = 기준 등록(알림 없음), firstRun = 57종 기억·상태만(줄 없음) */
export function planTwCha(opts: {
  rules: readonly ChaNotice[]; // 처음 보는 oaout 실질 법규 줄(--baseline 은 법규 검색 결과 + 목록)
  drafts: readonly ChaNotice[];
  news: readonly NewsRow[];
  foodRisk: readonly FoodRiskRow[] | null; // 이번에 못 받았으면 null
  prevFood: Record<string, string> | null;
  measures: readonly ChaMeasureRow[];
  items: readonly ListItem[];
  known: ReadonlySet<string>;
  mojLaws: readonly { title: string; url: string }[];
  recentRules: readonly { title: string; url: string }[]; // 30일 안 저장한 지정 공고(같은 건 연결)
  baseline: boolean;
  /** --baseline 의 시작일(소식 줄은 발표일을 아는 이 날 이후만) */
  since?: string;
  firstRun: boolean;
  now: string;
}): ChaPlan {
  const plan: ChaPlan = { docs: [], measureInserts: [], measureUpdates: [], counts: { rules: opts.rules.length, drafts: opts.drafts.length, news: opts.news.length, food: opts.foodRisk?.length ?? 0, foodOurs: 0 } };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date(opts.now));
  const keys = new Set<string>();
  const push = (d: Omit<ChaDocRow, "source" | "country" | "effective_on" | "first_seen_at" | "last_seen_at">, day: string | null) => {
    if (opts.known.has(d.doc_key) || keys.has(d.doc_key)) return;
    keys.add(d.doc_key);
    plan.docs.push({
      ...d,
      source: TW_CHA_SOURCE,
      country: "TW",
      effective_on: null,
      matched_terms: [...new Set([...d.matched_terms, ...(opts.baseline ? [TW_CHA_LABEL.baseline] : [])])],
      first_seen_at: opts.baseline && day ? new Date(`${day}T09:00:00+08:00`).toISOString() : opts.now,
      last_seen_at: opts.now,
    });
  };
  const mojLines = (title: string) => twMojLinks(title, opts.mojLaws).map((l) => `같은 법령 개정(대만 法規資料庫): ${l.title} (${l.url})`);
  const designated: { title: string; url: string }[] = [...opts.recentRules];
  const quoted = (t: string) => t.match(/「([^」]+)」/)?.[1] ?? t;

  // 1. 지정·실질 공고(oaout)
  if (!opts.firstRun) {
    for (const r of opts.rules) {
      const desig = isDesignation(r.title);
      const m = chaMatch(r.title, opts.items);
      if (!desig && !m.itemNos.length) continue;
      // 같은 이름의 공고를 다른 출처(법규 검색·목록)로 이미 넣었으면 하나만
      if (plan.docs.some((d) => quoted(d.title) === quoted(r.title) && d.published_on === r.date)) continue;
      push(
        {
          doc_key: `tw-cha:rule:${r.id}`,
          title: r.title,
          doc_type: desig ? designationKind(r.title) : TW_CHA_KIND.notice,
          issuer: "環境部",
          published_on: r.date,
          date_basis: "공고일",
          url: r.url,
          item_nos: m.itemNos,
          matched_terms: [...m.names, ...m.cas.map((c) => `CAS ${c}`), ...(desig && !m.itemNos.length ? [TW_CHA_LABEL.allChem] : [])],
          summary: [
            `공고 날짜: ${r.date ?? "-"}`,
            desig ? "대상 물질은 원문 첨부에서 확인" : "",
            m.names.length || m.cas.length ? `걸린 품목: ${[...m.names, ...m.cas].join(", ")}` : "",
            ...mojLines(r.title),
          ]
            .filter(Boolean)
            .join("\n"),
        },
        r.date,
      );
      if (desig) designated.push({ title: r.title, url: r.url });
    }
    // 2. 초안 예고
    for (const r of opts.drafts) {
      const desig = isDesignation(r.title);
      const m = chaMatch(r.title, opts.items);
      if (!desig && !m.itemNos.length) continue;
      push(
        {
          doc_key: `tw-cha:draft:${r.id}`,
          title: r.title,
          doc_type: TW_CHA_KIND.draft,
          issuer: "環境部",
          published_on: r.date,
          date_basis: "공고일",
          url: r.url,
          item_nos: m.itemNos,
          matched_terms: [...m.names, ...m.cas.map((c) => `CAS ${c}`), ...(desig && !m.itemNos.length ? [TW_CHA_LABEL.allChem] : [])],
          summary: [
            `예고 날짜: ${r.date ?? "-"}`,
            r.commentFrom || r.commentTo ? `의견 기간: ${r.commentFrom ?? ""} ~ ${r.commentTo ?? ""}` : "",
            desig ? "대상 물질은 원문 첨부에서 확인" : "",
            ...mojLines(r.title),
          ]
            .filter(Boolean)
            .join("\n"),
        },
        r.date,
      );
    }
    // 3. 소식(보조): lp-91 「公告毒性化學物質」·lp-492 「公告關注化學物質」은 지정 소식만 모은 목록이라 줄 자체를 지정 소식으로 본다(2026-12-10 담당자 확인)
    for (const r of opts.news) {
      const desig = true;
      const m = chaMatch(r.title, opts.items);
      if (!desig && !m.itemNos.length) continue;
      if (opts.baseline && !(r.publishedOn && r.publishedOn >= (opts.since ?? `${today.slice(0, 4)}-01-01`))) continue; // 이력은 발표일을 아는 since 이후만
      const same = designated.filter((d) => {
        const q = quoted(d.title);
        return q.length >= 6 && r.title.includes(q);
      });
      push(
        {
          doc_key: `tw-cha:news:${r.id}`,
          title: r.title,
          doc_type: desig ? designationKind(r.title, r.kind) : TW_CHA_KIND.notice,
          issuer: "環境部化學物質管理署",
          published_on: r.publishedOn ?? today,
          date_basis: r.publishedOn ? "발표일" : FOUND_DATE,
          url: r.url,
          item_nos: m.itemNos,
          matched_terms: [...m.names, ...m.cas.map((c) => `CAS ${c}`), ...(desig && !m.itemNos.length ? [TW_CHA_LABEL.allChem] : []), ...(same.length ? [TW_CHA_LABEL.sameCase] : [])],
          summary: [
            `발표 날짜: ${r.publishedOn ?? `${today}(찾은 날, 원문 발표일은 원문에서 확인)`}`,
            desig ? "대상 물질은 원문 첨부에서 확인" : "",
            ...same.map((d) => `같은 건(환경부 공고): ${d.title} (${d.url})`),
          ]
            .filter(Boolean)
            .join("\n"),
        },
        r.publishedOn,
      );
    }
  }

  // 4. 57종 식품안전 우려 화학물질(우리 품목 줄만 기억, 바뀜만 줄)
  if (opts.foodRisk) {
    const ours = foodRiskOurs(opts.foodRisk, opts.items);
    plan.counts.foodOurs = ours.length;
    const hsOf = new Map(opts.items.map((i) => [i.no, String(i.hs6 ?? "").replace(/\D/g, "")]));
    const nameOf = new Map(opts.items.map((i) => [i.no, i.nameKo]));
    const stored = new Map(opts.measures.map((m) => [`${m.hs6}|${m.regulation_id}`, m]));
    const seenKeys = new Set<string>();
    for (const o of ours) {
      const row: ChaMeasureRow = {
        source: "tw-cha",
        hs6: hsOf.get(o.no) ?? "",
        origin: "-",
        measure_type: FOOD_RISK_MEASURE,
        measure_name: FOOD_RISK_LIST_NAME,
        measure_origin: o.row.title,
        goods_desc: o.row.use,
        regulation_id: o.row.cas.join(","),
        celex: "",
        rate: "",
        start_on: null,
        end_on: null,
        is_active: true,
        last_seen_at: opts.now,
      };
      const k = `${row.hs6}|${row.regulation_id}`;
      seenKeys.add(k);
      const before = stored.get(k);
      if (!before) plan.measureInserts.push({ ...row, first_seen_at: opts.now });
      else plan.measureUpdates.push({ id: before.id!, cols: { measure_origin: row.measure_origin, goods_desc: row.goods_desc, is_active: true, last_seen_at: opts.now } });
    }
    for (const [k, m] of stored) if (!seenKeys.has(k) && m.is_active) plan.measureUpdates.push({ id: m.id!, cols: { is_active: false, last_seen_at: opts.now } });
    // 변경 줄: 지난 상태(지문)가 있을 때만(첫 실행·--baseline 은 기억만)
    if (opts.prevFood && !opts.baseline && !opts.firstRun) {
      const doc = (no: number, what: "추가" | "삭제" | "내용 변경", r: FoodRiskRow | null, fp: string) =>
        push(
          {
            doc_key: `tw-cha:food:${no}@${fp}`,
            title: `${r?.title ?? nameOf.get(no) ?? no}（${FOOD_RISK_LIST_NAME}）`,
            doc_type: TW_CHA_KIND.foodRisk,
            issuer: "環境部化學物質管理署",
            published_on: today,
            date_basis: FOUND_DATE,
            url: TW_CHA_FOOD_RISK_PAGE,
            item_nos: [no],
            matched_terms: [what, ...(r ? r.cas.map((c) => `CAS ${c}`) : [])],
            summary: [
              `변경: 우리 품목 줄 ${what}`,
              r ? `물질: ${r.title}${r.english ? ` (${r.english})` : ""}` : `물질: ${nameOf.get(no) ?? no}(목록에서 빠짐)`,
              r?.cas.length ? `CAS: ${r.cas.join(", ")}` : "",
              r?.management ? `관리 현황: ${r.management}` : "",
              r?.use ? `주요 용도: ${r.use}` : "",
              r?.misuse ? `오용 사례: ${r.misuse}` : "",
            ]
              .filter(Boolean)
              .join("\n"),
          },
          today,
        );
      const now = new Map(ours.map((o) => [String(o.no), o]));
      for (const [no, o] of now) {
        const before = opts.prevFood[no];
        if (!before) doc(o.no, "추가", o.row, o.fp);
        else if (before !== o.fp) doc(o.no, "내용 변경", o.row, o.fp);
      }
      for (const no of Object.keys(opts.prevFood)) if (!now.has(no)) doc(Number(no), "삭제", null, `removed-${opts.prevFood[no]}`);
    }
  }
  return plan;
}

// ---------- 읽기·저장·실행 ----------

async function loadKnown(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", TW_CHA_SOURCE).limit(10_000);
  if (error) throw new Error(`화학물질관리서 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
async function loadMeasures(db: SupabaseClient): Promise<ChaMeasureRow[]> {
  const { data, error } = await db
    .from(TABLE_MEASURES)
    .select("id, source, hs6, origin, measure_type, measure_name, measure_origin, goods_desc, regulation_id, celex, rate, start_on, end_on, is_active, last_seen_at")
    .eq("source", TW_CHA_SOURCE);
  if (error) throw new Error(`57종 목록 기억 읽기 실패: ${error.message}`);
  return (data ?? []) as unknown as ChaMeasureRow[];
}
async function loadMojLaws(db: SupabaseClient): Promise<{ title: string; url: string }[]> {
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "tw-moj").limit(200);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title ?? ""), url: String(r.url ?? "") }));
}
/** 30일 안에 저장한 지정 공고(소식 줄과 같은 건 연결) */
async function loadRecentRules(db: SupabaseClient, now: string): Promise<{ title: string; url: string }[]> {
  const since = new Date(new Date(now).getTime() - 30 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", TW_CHA_SOURCE).in("doc_type", [TW_CHA_KIND.toxic, TW_CHA_KIND.concern]).like("doc_key", "tw-cha:rule:%").gte("first_seen_at", since).limit(100);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title ?? ""), url: String(r.url ?? "") }));
}

export class ChaMigrationMissingError extends Error {}
export async function saveTwChaPlan(db: SupabaseClient, plan: ChaPlan): Promise<void> {
  const check = (msg: string) => {
    if (/source_check|violates check constraint/i.test(msg)) throw new ChaMigrationMissingError(`출처 제약에 tw-cha 가 없음(migration 전): ${msg}`);
  };
  if (plan.docs.length) {
    const { error } = await db.from(TABLE_DOCS).insert(plan.docs);
    if (error) {
      check(error.message);
      throw new Error(`화학물질관리서 줄 저장 실패: ${error.message}`);
    }
  }
  if (plan.measureInserts.length) {
    const { error } = await db.from(TABLE_MEASURES).insert(plan.measureInserts);
    if (error) {
      check(error.message);
      throw new Error(`57종 목록 기억 저장 실패: ${error.message}`);
    }
  }
  for (const u of plan.measureUpdates) {
    const { error } = await db.from(TABLE_MEASURES).update(u.cols).eq("id", u.id);
    if (error) throw new Error(`57종 목록 기억 고침 실패: ${error.message}`);
  }
}

export type TwChaRunResult = { skipped: string | null; calls: number; seconds: number; plan: ChaPlan | null; errors: string[] };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 한 번 실행. baseline = 올해 이력(법규 검색 + 목록) 기준 등록. 첫 실행은 57종 기억·상태만. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀 */
export async function runTwChaCheck(opts: {
  db: SupabaseClient;
  adapter: TwChaAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  baseline?: { since: string };
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<TwChaRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: TwChaRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  let state: ChaState | null = null;
  let prev: ChaState | null = null;
  try {
    const [notes, known, measures, mojLaws, recentRules] = await Promise.all([
      loadLatestStateNote(opts.db, TW_CHA_RUN_SOURCE),
      loadKnown(opts.db),
      loadMeasures(opts.db),
      loadMojLaws(opts.db),
      loadRecentRules(opts.db, now),
    ]);
    prev = chaStateFromNote(notes[0]?.note);
    const baseline = Boolean(opts.baseline);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(startedAt);
    const since = opts.baseline?.since ?? "9999";

    // oaout 실질 법규(+ 이력은 법규 검색)
    const ruleList = await opts.adapter.rules();
    const lawRows = baseline ? (await opts.adapter.lawSearch(since, today)).map((r) => ({ ...r, id: `law-${r.id}` })) : [];
    const seenRules = new Set(prev?.rules ?? []);
    const rules = baseline ? [...ruleList, ...lawRows].filter((r) => (r.date ?? "") >= since) : prev ? ruleList.filter((r) => !seenRules.has(r.id)) : [];
    // 초안 예고
    const d1 = await opts.adapter.drafts(1);
    const draftList = baseline && d1.length >= 10 ? [...d1, ...(await opts.adapter.drafts(2))] : d1;
    const seenDrafts = new Set(prev?.drafts ?? []);
    const drafts = baseline ? draftList.filter((r) => (r.date ?? "") >= since) : prev ? draftList.filter((r) => !seenDrafts.has(r.id)) : [];
    // 소식(보조): 처음 보는 줄 중 남길 것만 상세(발표일)
    const toxic = await opts.adapter.news("toxic");
    const concern = await opts.adapter.news("concern");
    const seenNews = new Set(prev?.news ?? []);
    const newsAll = [...toxic.map((r) => ({ ...r, kind: "toxic" as const })), ...concern.map((r) => ({ ...r, kind: "concern" as const }))];
    const newsTargets = baseline ? newsAll : prev ? newsAll.filter((r) => !seenNews.has(r.id)) : [];
    const news: NewsRow[] = [];
    for (const r of newsTargets) {
      if (known.has(`tw-cha:news:${r.id}`)) continue;
      // 발표일: lp-492(관심)는 목록 날짜(실제 날짜, 담당자 결정), lp-91(독성)은 목록 날짜가 사이트 갱신일이라 cha 상세의 資料發布日期(못 읽으면 찾은 날)
      if (r.kind === "concern") {
        news.push({ ...r, publishedOn: r.listDate });
        continue;
      }
      const d = await opts.adapter.detail(r.url);
      news.push({ ...r, publishedOn: d?.publishedOn ?? null });
    }
    // 57종 목록
    const foodRisk = await opts.adapter.foodRisk();

    const firstRun = !prev && !baseline;
    result.plan = planTwCha({ rules, drafts, news, foodRisk, prevFood: prev?.food ?? null, measures, items: opts.items, known, mojLaws, recentRules, baseline, since: opts.baseline?.since, firstRun, now });
    const ours = foodRiskOurs(foodRisk, opts.items);
    state = {
      rules: ruleList.map((r) => r.id),
      drafts: d1.map((r) => r.id),
      news: newsAll.map((r) => r.id),
      food: Object.fromEntries(ours.map((o) => [String(o.no), o.fp])),
      foodCount: foodRisk.length,
    };
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun) {
      try {
        await saveTwChaPlan(opts.db, result.plan);
      } catch (e) {
        if (e instanceof ChaMigrationMissingError) {
          result.skipped = e.message;
          opts.log(`${TW_CHA_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw e;
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
    state = null;
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const mode = opts.baseline ? `기준 등록(${opts.baseline.since} 이후)` : prev ? "매일" : "첫 실행(57종 기억·상태만)";
  const text = p
    ? `${mode}, 요청 ${result.calls}번, ${result.seconds}초, 공고 ${p.counts.rules}·초안 ${p.counts.drafts}·소식 ${p.counts.news}줄, ` +
      `57종 목록 ${p.counts.food}(우리 품목 ${p.counts.foodOurs}, 기억 +${p.measureInserts.length}·고침 ${p.measureUpdates.length}), 새 줄 ${p.docs.length}`
    : `요청 ${result.calls}번, 계획 없음`;
  const note = state && !result.errors.length ? chaNoteWithState(text, state) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${TW_CHA_SITE_KO} [${TW_CHA_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
