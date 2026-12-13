// 일본 세관(customs.go.jp) 새 소식·특수관세 표·사전교시 회답(2026-12-10, 88단계). 06:30 해외 확인이 사이트들과 동시에 부른다.
//
// 저장하는 것(우리 품목·규제 관련만, 2026-12-10 담당자 결정):
//   - 새 소식: 제목에 우리 품목 일본어 이름(itemOverseasTerms "ja" + 일본 이름 규칙)·HS 가 있는 줄 → "세관 공지".
//     품목표·분류 개정(統計品目表·関税率表解説·分類例規) → "품목 분류 개정", 관련 품목 "확인 필요". 특수관세 공지도 우리 품목일 때만(위 규칙 그대로).
//   - 특수관세 부과 중·조사 중: 우리 품목(이름·HS 6자리) 줄만 regulation_overseas_measures(source jp-customs)에 기억한다.
//     지금 걸린 조치는 목록에 보이지 않고 품목 상세 '현재 적용 규제'에만(12/7 결정). 새로 생김·세율 바뀜·기간 바뀜·근거 정령 추가·끝남 날만 변경 줄.
//   - 사전교시 회답: 처리일 이후 검색(하루 1번 묶음, 최근 RULING_LOOKBACK_DAYS 일) → 세번 앞 6자리 = 우리 HS 6자리 또는 一般的品名에 우리 일본어 이름.
//     걸린 회답만 상세 1번(분류 이유·다른 법령). 키 = 등록번호 + 세번.
// 처음(성공한 실행 기록이 없거나 이력 실행)은 "기준 등록"(알림 없음). e-Gov(jp-egov)에 같은 정령이 최근 7일 안에 새로 잡혔으면 "e-Gov 정령과 같음"(메일·카드 한 번만).

import { FOUND_DATE } from "./overseas-dates";
import type { SupabaseClient } from "@supabase/supabase-js";
import { seoulDaysAgo, timeLimitText } from "../_adapters/overseas/common";
import { onlyPartialMatch } from "../_adapters/overseas/jp-egov/real";
import { CustomsStopError } from "../_adapters/overseas/jp-customs/real";
import type { CustomsAdapter, CustomsNews, DutyEntry, RulingDetail, RulingRow } from "../_adapters/overseas/jp-customs/types";
import type { ListItem } from "./item-list";
import { itemOverseasTerms } from "./overseas-names";
import { CUSTOMS_KIND, CUSTOMS_LABEL, CUSTOMS_SITE_KO, CUSTOMS_SOURCE, dutyKo } from "./jp-customs-view";

export { CUSTOMS_SOURCE, CUSTOMS_SITE_KO, CUSTOMS_KIND, CUSTOMS_LABEL } from "./jp-customs-view";
/** 실행 기록 출처(failure-streak.ts 의 해외 접두어 + jp-customs). 3일 연속 실패면 화면 팝업·메일 */
export const CUSTOMS_RUN_SOURCE = "regulation-overseas-jp-customs";
/** 매일 사전교시 검색 범위(처리일). 회답은 처리일보다 늦게 올라오므로 넉넉히(2026-12-10: 처리일 100건 ≈ 3주 반) */
export const RULING_LOOKBACK_DAYS = 45;
/** 매일 사전교시 쪽 상한(100건씩). 이력은 RULING_HISTORY_MAX_PAGES */
export const RULING_DAILY_MAX_PAGES = 5;
export const RULING_HISTORY_MAX_PAGES = 40;
/** 품목표·분류 개정 단어 */
export const NOMENCLATURE_WORDS: readonly string[] = ["統計品目表", "関税率表解説", "分類例規"];
const TABLE_DOCS = "regulation_overseas_docs";
const TABLE_MEASURES = "regulation_overseas_measures";

export type CustomsHit = { no: number; terms: string[] };

/** 글 속 우리 품목 일본어 이름(가타카나·酸·化 앞 글자, 脂肪酸·エステル·樹脂 뒤 글자면 다른 물질 이름의 일부라 뺀다) */
export function customsNameHits(text: string, items: readonly ListItem[]): CustomsHit[] {
  const out: CustomsHit[] = [];
  for (const it of items) {
    const terms = itemOverseasTerms(it, "ja").filter((w) => text.includes(w) && onlyPartialMatch([text], w) === false);
    if (terms.length) out.push({ no: it.no, terms });
  }
  return out;
}

/** 글 속 HS 6자리("2815.20"·"281520", 앞뒤가 숫자가 아님) */
export function customsHsHits(text: string, items: readonly ListItem[]): CustomsHit[] {
  const out: CustomsHit[] = [];
  for (const it of items) {
    const hs = String(it.hs6 ?? "").replace(/\D/g, "");
    if (hs.length !== 6) continue;
    if (new RegExp(`(?<![0-9])${hs.slice(0, 4)}\\.?${hs.slice(4)}(?![0-9])`).test(text)) out.push({ no: it.no, terms: [`HS ${hs.slice(0, 4)}.${hs.slice(4)}`] });
  }
  return out;
}

const merge = (...lists: CustomsHit[][]): CustomsHit[] => {
  const m = new Map<number, Set<string>>();
  for (const h of lists.flat()) m.set(h.no, new Set([...(m.get(h.no) ?? []), ...h.terms]));
  return [...m].map(([no, t]) => ({ no, terms: [...t] })).sort((a, b) => a.no - b.no);
};

/** 새 소식 한 줄: 우리 품목(이름·HS) 또는 품목표·분류 개정. 아니면 null */
export function newsMatch(n: CustomsNews, items: readonly ListItem[]): { hits: CustomsHit[]; nomenclature: string[] } | null {
  const hits = merge(customsNameHits(n.title, items), customsHsHits(n.title, items));
  const nomenclature = NOMENCLATURE_WORDS.filter((w) => n.title.includes(w));
  return hits.length || nomenclature.length ? { hits, nomenclature } : null;
}

/** 특수관세 줄: 対象品目 HS 6자리 또는 물품 이름·対象品目에 우리 일본어 이름 */
export function dutyMatch(e: DutyEntry, items: readonly ListItem[]): CustomsHit[] {
  const byHs = items.filter((it) => e.hs6.includes(String(it.hs6 ?? "").replace(/\D/g, ""))).map((it) => ({ no: it.no, terms: [`HS ${String(it.hs6).slice(0, 4)}.${String(it.hs6).slice(4)}`] }));
  return merge(byHs, customsNameHits(`${e.name} ${e.target}`, items));
}

/** 사전교시 줄: 세번 앞 6자리 = 우리 HS 6자리 또는 一般的品名에 우리 일본어 이름 */
export function rulingMatch(r: RulingRow, items: readonly ListItem[]): CustomsHit[] {
  const hs6 = r.hsCode.replace(/\D/g, "").slice(0, 6);
  const byHs = items.filter((it) => String(it.hs6 ?? "").replace(/\D/g, "") === hs6).map((it) => ({ no: it.no, terms: [`HS ${hs6.slice(0, 4)}.${hs6.slice(4)}`] }));
  return merge(byHs, customsNameHits(r.name, items));
}

export const newsKey = (n: Pick<CustomsNews, "date" | "title">) => `news:${n.date}:${n.title.slice(0, 200)}`;
export const rulingKey = (r: Pick<RulingRow, "regNo" | "hsCode">) => `ruling:${r.regNo}:${r.hsCode}`;
/** 특수관세 기억 줄의 같은 줄 기준: 상태 + 종류 + 물품 이름(원산지 포함) + 품목 HS */
export const dutyKey = (status: string, kind: string, name: string, hs6: string) => `${status}:${kind}|${name}|${hs6}`;

export type MeasureRow = {
  id?: number;
  source: "jp-customs";
  hs6: string;
  origin: string;
  measure_type: string; // "부과 중:不当廉売関税" / "조사 중:不当廉売関税"
  measure_name: string; // 종류 원문
  measure_origin: string; // 물품 이름(h3·조사 링크 글, 원산지 포함)
  goods_desc: string; // 対象品目 원문(조사 중은 물품 이름)
  regulation_id: string; // 근거 정령 이름들(" / ")
  celex: string;
  rate: string;
  start_on: string | null;
  end_on: string | null;
  is_active: boolean;
  first_seen_at?: string;
  last_seen_at: string;
};
const measureKeyOf = (m: Pick<MeasureRow, "measure_type" | "measure_origin" | "hs6">) => `${m.measure_type}|${m.measure_origin}|${m.hs6}`;

// 정형 고시만 번역한다. 제목이 달라지면 일반 번역 경로에 맡긴다.
export function customsTitleKo(title: string): string | null {
  const hit = title.normalize("NFKC").trim().match(/^輸出統計品目表及び輸入統計品目表を定める等の件の一部を改正する件\(令和(元|[1-9]\d?)年財務省告示第([1-9]\d*)号\)$/);
  if (!hit) return null;
  const year = 2018 + (hit[1] === "元" ? 1 : Number(hit[1]));
  return `수출통계품목표 및 수입통계품목표의 지정 등에 관한 고시 일부개정(${year}년 재무성 고시 제${hit[2]}호)`;
}

export type CustomsDocRow = {
  title_ko?: string;
  title_ko_model?: string;
  title_ko_at?: string;
  source: "jp-customs";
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

export type CustomsPlan = {
  docs: CustomsDocRow[];
  measureInserts: MeasureRow[];
  measureUpdates: { id: number; cols: Partial<MeasureRow> }[];
  counts: { news: number; newsHits: number; nomenclature: number; duties: number; dutyHits: number; rulings: number; rulingHits: number; newDocs: number; alerts: number };
};

/** 처음 보는 우리 품목 회답(상세를 열 것). 이미 저장한 키는 빼고 */
export function rulingTargets(rows: readonly RulingRow[], items: readonly ListItem[], known: ReadonlySet<string>): RulingRow[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = rulingKey(r);
    if (seen.has(k) || known.has(k) || !rulingMatch(r, items).length) return false;
    seen.add(k);
    return true;
  });
}

const at9 = (day: string | null, fallback: string) => (day ? new Date(`${day}T09:00:00+09:00`).toISOString() : fallback);
const hsDot = (hs6: string) => `${hs6.slice(0, 4)}.${hs6.slice(4)}`;

/** 계획(순수). baseline = 처음 기준 등록(알림 없음). egovTitles = 최근 7일 안에 새로 잡힌 e-Gov 줄 제목 → 주소 */
export function planCustoms(opts: {
  news: readonly CustomsNews[];
  duties: readonly DutyEntry[];
  rulings: readonly RulingRow[];
  details: ReadonlyMap<string, RulingDetail | null | Error>;
  knownDocs: ReadonlySet<string>;
  measures: readonly MeasureRow[];
  egovTitles: ReadonlyMap<string, string>;
  items: readonly ListItem[];
  now: string;
  baseline: boolean;
}): CustomsPlan {
  const { items, now, baseline, knownDocs } = opts;
  const today = seoulDaysAgo(0, new Date(now));
  const plan: CustomsPlan = {
    docs: [],
    measureInserts: [],
    measureUpdates: [],
    counts: { news: opts.news.length, newsHits: 0, nomenclature: 0, duties: opts.duties.length, dutyHits: 0, rulings: opts.rulings.length, rulingHits: 0, newDocs: 0, alerts: 0 },
  };
  const keys = new Set<string>();
  const push = (d: Omit<CustomsDocRow, "source" | "country" | "effective_on" | "last_seen_at" | "first_seen_at">, day: string | null, sameEgov = false) => {
    if (knownDocs.has(d.doc_key) || keys.has(d.doc_key)) return;
    keys.add(d.doc_key);
    const terms = [...d.matched_terms];
    if (baseline) terms.push(CUSTOMS_LABEL.baseline);
    if (sameEgov) terms.push(CUSTOMS_LABEL.sameEgov);
    const ko = customsTitleKo(d.title);
    const translated = ko ? { title_ko: ko, title_ko_model: "jp-customs-template-v1", title_ko_at: now } : {};
    plan.docs.push({ ...d, ...translated, source: CUSTOMS_SOURCE as "jp-customs", country: "JP", effective_on: null, matched_terms: [...new Set(terms)], first_seen_at: baseline ? at9(day, now) : now, last_seen_at: now });
    plan.counts.newDocs += 1;
    if (!baseline && !sameEgov) plan.counts.alerts += 1;
  };
  // 1. 새 소식
  for (const n of opts.news) {
    const m = newsMatch(n, items);
    if (!m) continue;
    if (m.hits.length) plan.counts.newsHits += 1;
    else plan.counts.nomenclature += 1;
    const sameEgov = [...opts.egovTitles.keys()].some((t) => t.length >= 6 && n.title.includes(t));
    push(
      {
        doc_key: newsKey(n),
        title: n.title,
        doc_type: m.hits.length ? CUSTOMS_KIND.news : CUSTOMS_KIND.nomenclature,
        issuer: "",
        published_on: n.date,
        url: n.url,
        item_nos: m.hits.map((h) => h.no),
        matched_terms: [...m.hits.flatMap((h) => h.terms), ...m.nomenclature, ...(m.hits.length ? [] : [CUSTOMS_LABEL.itemCheck])],
        summary: [`분류: ${n.category}`, n.pdf ? "원문은 PDF(세관 화면에서 확인)" : ""].filter(Boolean).join("\n"),
      },
      n.date,
      sameEgov,
    );
  }
  // 2. 특수관세(우리 품목만 기억)
  const current = new Map<string, MeasureRow>();
  const entryOf = new Map<string, { e: DutyEntry; hits: CustomsHit[] }>();
  for (const e of opts.duties) {
    const hits = dutyMatch(e, items);
    if (!hits.length) continue;
    plan.counts.dutyHits += 1;
    const hsList = [...new Set(hits.map((h) => String(items.find((i) => i.no === h.no)?.hs6 ?? "").replace(/\D/g, "")).filter((x) => x.length === 6))];
    for (const hs6 of hsList.length ? hsList : [e.hs6[0] ?? ""]) {
      const row: MeasureRow = {
        source: "jp-customs",
        hs6,
        origin: e.origins.join(",") || "-",
        measure_type: `${e.status}:${e.kind}`,
        measure_name: e.kind,
        measure_origin: e.name,
        goods_desc: e.target || e.name,
        regulation_id: e.basis.map((b) => b.title).join(" / "),
        celex: "",
        rate: e.rate,
        start_on: e.startOn,
        end_on: e.endOn,
        is_active: true,
        last_seen_at: now,
      };
      current.set(measureKeyOf(row), row);
      entryOf.set(measureKeyOf(row), { e, hits });
    }
  }
  const stored = new Map(opts.measures.filter((m) => m.is_active).map((m) => [measureKeyOf(m), m]));
  const dutyDoc = (key: string, change: string, what: string, m: MeasureRow, hits: CustomsHit[], e: DutyEntry | null) => {
    const status = m.measure_type.split(":")[0];
    const sameEgov = e ? e.basis.some((b) => opts.egovTitles.has(b.title)) : false;
    push(
      {
        doc_key: `duty:${key}@${change}@${today}`,
        title: m.measure_origin,
        doc_type: `${dutyKo(m.measure_name)} ${what}`,
        issuer: "",
        published_on: today,
        date_basis: FOUND_DATE,
        url: e?.url ?? (status === "조사 중" ? "https://www.customs.go.jp/tokusyu/chosakamotsu_index.htm" : "https://www.customs.go.jp/tokusyu/kazeikamotsu_index.htm"),
        item_nos: hits.map((h) => h.no),
        matched_terms: [...hits.flatMap((h) => h.terms), `${status}`],
        summary: [
          `상태: ${status}`,
          `대상 물품: ${m.goods_desc}`,
          m.hs6 ? `세번(HS): ${hsDot(m.hs6)}` : "",
          m.rate ? `세율: ${m.rate}` : "",
          m.start_on || m.end_on ? `과세 기간: ${m.start_on ?? ""} ~ ${m.end_on ?? ""}` : "",
          m.regulation_id ? `근거 정령: ${m.regulation_id}` : "",
          ...(e ? e.basis.filter((b) => opts.egovTitles.has(b.title)).map((b) => `같은 정령(e-Gov): ${opts.egovTitles.get(b.title)}`) : []),
        ]
          .filter(Boolean)
          .join("\n"),
      },
      today,
      sameEgov,
    );
  };
  for (const [k, row] of current) {
    const before = stored.get(k);
    const { e, hits } = entryOf.get(k)!;
    const isInvestigation = row.measure_type.startsWith("조사 중");
    if (!before) {
      plan.measureInserts.push({ ...row, first_seen_at: now });
      if (!baseline) dutyDoc(k, "new", isInvestigation ? "조사 시작" : "부과", row, hits, e);
      continue;
    }
    const cols: Partial<MeasureRow> = { last_seen_at: now };
    const changes: string[] = [];
    if (before.rate !== row.rate) {
      cols.rate = row.rate;
      changes.push("세율 바뀜");
    }
    if ((before.end_on ?? null) !== (row.end_on ?? null) || (before.start_on ?? null) !== (row.start_on ?? null)) {
      cols.start_on = row.start_on;
      cols.end_on = row.end_on;
      changes.push((row.end_on ?? "") > (before.end_on ?? "") ? "기간 연장" : "기간 바뀜");
    }
    if (before.regulation_id !== row.regulation_id) {
      cols.regulation_id = row.regulation_id;
      changes.push("근거 정령 바뀜");
    }
    if (before.goods_desc !== row.goods_desc) cols.goods_desc = row.goods_desc;
    plan.measureUpdates.push({ id: before.id!, cols });
    if (changes.length && !baseline) dutyDoc(k, changes.join("+"), changes.join("·"), row, hits, e);
  }
  for (const [k, before] of stored) {
    if (current.has(k)) continue;
    plan.measureUpdates.push({ id: before.id!, cols: { is_active: false, last_seen_at: now } });
    const isInvestigation = before.measure_type.startsWith("조사 중");
    const its = items.filter((i) => String(i.hs6 ?? "").replace(/\D/g, "") === before.hs6).map((i) => ({ no: i.no, terms: [`HS ${hsDot(before.hs6)}`] }));
    if (!baseline) dutyDoc(k, "end", isInvestigation ? "조사 끝남" : "끝남", before, its, null);
  }
  // 3. 사전교시 회답(걸린 줄만, 상세가 있으면 분류 이유·다른 법령)
  for (const r of opts.rulings) {
    const hits = rulingMatch(r, items);
    if (!hits.length) continue;
    plan.counts.rulingHits += 1;
    const d = opts.details.get(r.url);
    const det = d && !(d instanceof Error) ? d : null;
    push(
      {
        doc_key: rulingKey(r),
        title: r.name,
        doc_type: CUSTOMS_KIND.ruling,
        issuer: det?.customs ? `${det.customs}税関` : "",
        published_on: r.date,
        url: r.url,
        item_nos: hits.map((h) => h.no),
        matched_terms: hits.flatMap((h) => h.terms),
        summary: [
          `세번: ${r.hsCode}`,
          `등록번호: ${r.regNo}`,
          det?.duty ? `관세율: ${det.duty}` : "",
          det?.reason ? `분류 이유: ${det.reason}` : "",
          det?.laws ? `다른 법령: ${det.laws}` : "",
          det ? "" : `물품 개요: ${r.summary}`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
      r.date,
    );
  }
  return plan;
}

/** 저장한 세관 문서 키(같은 줄을 두 번 넣지 않게) */
async function loadKnownDocs(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", CUSTOMS_SOURCE).limit(10_000);
  if (error) throw new Error(`세관 문서 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
async function loadMeasures(db: SupabaseClient): Promise<MeasureRow[]> {
  const { data, error } = await db
    .from(TABLE_MEASURES)
    .select("id, source, hs6, origin, measure_type, measure_name, measure_origin, goods_desc, regulation_id, celex, rate, start_on, end_on, is_active, last_seen_at")
    .eq("source", CUSTOMS_SOURCE);
  if (error) throw new Error(`세관 특수관세 기억 읽기 실패: ${error.message}`);
  return (data ?? []).map((r) => ({ ...(r as unknown as MeasureRow), start_on: r.start_on ? String(r.start_on).slice(0, 10) : null, end_on: r.end_on ? String(r.end_on).slice(0, 10) : null }));
}
/** 최근 7일 안에 새로 잡힌 e-Gov 줄(제목 → 주소): 같은 정령이면 세관 줄은 메일·카드에 다시 넣지 않는다 */
async function loadRecentEgov(db: SupabaseClient, now: string): Promise<Map<string, string>> {
  const since = new Date(new Date(now).getTime() - 7 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "jp-egov").eq("is_active", true).gte("first_seen_at", since).limit(500);
  if (error) return new Map();
  return new Map((data ?? []).map((r) => [String(r.title), String(r.url)]));
}
/** 성공한 세관 실행이 있었는지(없으면 처음 = 기준 등록) */
async function hasSuccessfulRun(db: SupabaseClient): Promise<boolean> {
  const { data, error } = await db.from("collection_runs").select("id").eq("source", CUSTOMS_RUN_SOURCE).eq("success", true).limit(1);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  return Boolean(data?.length);
}

/** 계획 저장. 출처 제약(migration 전)에 걸리면 MigrationMissingError */
export class MigrationMissingError extends Error {}
export async function saveCustomsPlan(db: SupabaseClient, plan: CustomsPlan): Promise<void> {
  const check = (msg: string) => {
    if (/source_check|violates check constraint/i.test(msg)) throw new MigrationMissingError(`출처 제약에 jp-customs 가 없음(migration 전): ${msg}`);
  };
  // 문서 줄을 먼저 넣는다(출처 제약에 걸리면 특수관세 기억도 넣지 않은 채 멈춘다)
  for (let i = 0; i < plan.docs.length; i += 200) {
    const { error } = await db.from(TABLE_DOCS).insert(plan.docs.slice(i, i + 200));
    if (error) {
      check(error.message);
      throw new Error(`세관 문서 저장 실패: ${error.message}`);
    }
  }
  if (plan.measureInserts.length) {
    const { error } = await db.from(TABLE_MEASURES).insert(plan.measureInserts);
    if (error) {
      check(error.message);
      throw new Error(`특수관세 기억 저장 실패: ${error.message}`);
    }
  }
  for (const u of plan.measureUpdates) {
    const { error } = await db.from(TABLE_MEASURES).update(u.cols).eq("id", u.id);
    if (error) throw new Error(`특수관세 기억 고침 실패: ${error.message}`);
  }
}

export type CustomsRunResult = {
  skipped: string | null;
  baseline: boolean;
  calls: number;
  seconds: number;
  plan: CustomsPlan | null;
  rulingSince: string;
  rulingPages: number;
  rulingTotal: number;
  errors: string[];
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/**
 * 한 번 실행: 새 소식 1 + 특수관세 2 + 사전교시(검색 화면 1 + 쪽마다 1) + 걸린 새 회답 상세 → 계획 → (dry-run 이 아니면) 저장 + 실행 기록.
 * history 가 있으면 사전교시를 그날부터(이력) 받고 기준 등록. migration 전이면 저장 단계에서 건너뛰고 실행 기록을 남기지 않는다.
 */
export async function runCustomsCheck(opts: {
  db: SupabaseClient;
  adapter: CustomsAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  history?: { since: string };
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<CustomsRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const today = seoulDaysAgo(0, startedAt);
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const rulingSince = opts.history?.since ?? seoulDaysAgo(RULING_LOOKBACK_DAYS, startedAt);
  const result: CustomsRunResult = { skipped: null, baseline: false, calls: 0, seconds: 0, plan: null, rulingSince, rulingPages: 0, rulingTotal: 0, errors: [] };
  try {
    result.baseline = Boolean(opts.history) || !(await hasSuccessfulRun(opts.db));
    const [knownDocs, measures, egovTitles] = await Promise.all([loadKnownDocs(opts.db), loadMeasures(opts.db), loadRecentEgov(opts.db, now)]);
    const news = await opts.adapter.news(today);
    const duties = await opts.adapter.duties();
    const r = await opts.adapter.rulings(rulingSince, opts.history ? RULING_HISTORY_MAX_PAGES : RULING_DAILY_MAX_PAGES);
    result.rulingPages = r.pages;
    result.rulingTotal = r.total;
    const details = new Map<string, RulingDetail | null | Error>();
    for (const t of rulingTargets(r.rows, opts.items, knownDocs)) {
      try {
        details.set(t.url, await opts.adapter.rulingDetail(t.url));
      } catch (e) {
        details.set(t.url, e instanceof Error ? e : new Error(String(e)));
        if (e instanceof CustomsStopError) throw e;
      }
    }
    result.plan = planCustoms({ news, duties, rulings: r.rows, details, knownDocs, measures, egovTitles, items: opts.items, now, baseline: result.baseline });
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun) await saveCustomsPlan(opts.db, result.plan);
  } catch (e) {
    if (e instanceof MigrationMissingError) {
      result.skipped = e.message;
      opts.log(`${CUSTOMS_SITE_KO}: 건너뜀 — ${e.message}`);
    } else result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const c = result.plan?.counts;
  const note =
    `${opts.history ? `이력 ${rulingSince} 이후` : "매일"}${result.baseline ? "(기준 등록)" : ""}, 요청 ${result.calls}번, ${result.seconds}초, ` +
    (c
      ? `새 소식 ${c.news}줄(품목 ${c.newsHits}·분류 개정 ${c.nomenclature}), 특수관세 ${c.duties}줄(우리 품목 ${c.dutyHits}), 사전교시 ${rulingSince}~ ${result.rulingTotal}건 ${result.rulingPages}쪽(우리 품목 ${c.rulingHits}), 새 줄 ${c.newDocs}·알림 ${c.alerts}`
      : "계획 없음");
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: c?.newDocs ?? 0, note, startedAt });
  opts.log(`${CUSTOMS_SITE_KO} [${CUSTOMS_SOURCE}] ${note}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
