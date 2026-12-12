// 대만 財政部關務署(web.customs.gov.tw) 감시(2026-12-10, 94단계). 06:30 해외 확인이 사이트들과 동시에 부른다.
//
// 1. 반덤핑·상계관세(/multiplehtml/717): 목차 1번 → 표 4개(현행 부과·조사 중·근년 반덤핑·근년 상계관세) 중 發布日期가 바뀐 게 있으면 4개 다 받는다.
//    사건 물품 이름(표 앞 제목·caption)을 우리 품목 번체 이름으로만 맞춘다(HS 번호는 표에 없음, 담당자 결정).
//    우리 품목 사건만 regulation_overseas_measures(source tw-customs)에 기억하고, 새 사건·상태 변경·새 공고·기간 바뀜만 변경 줄로 남긴다(88단계 방식).
//    이미 부과 중인 조치는 목록에 새 줄로 보이지 않고 품목 상세 '현재 적용 규제'에만(첫 실행·--baseline 은 기억만).
// 2. 업무 공고(/multiplehtml/698): 매일 1쪽(10줄), 처음 보는 줄이 10줄이면 2쪽까지. 제목에 우리 품목 번체 이름·HS 가 있을 때만.
// 3. 법규 예고 의견 종합 회신(/multiplehtml/2827) 1쪽: 처음 보는 줄 중 우리 품목 또는 수입 규제 말이 있을 때만.
// - 개인·회사 처분 제목은 어댑터 parse 에서 버린다. 여기서도 저장·로그 전에 한 번 더 거른다. 로그·실행 기록에는 개수만, 제목은 저장하는 줄만.
// - 상태(본 공고·회신 id, 반덤핑 표 날짜)는 실행 기록 note "STATE:" 중 가장 최근 1개(tw-trade 와 같은 방식, loadLatestStateNote).

import { FOUND_DATE } from "./overseas-dates";
import { timeLimitText } from "../_adapters/overseas/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adTableOf, hsInText, isPersonalDisposition, rocToIso } from "../_adapters/overseas/tw-customs/parse";
import type { TwCustomsAdapter, TwcCase, TwcCurrent, TwcEvent, TwcIndexRow, TwcListRow, TwcTable } from "../_adapters/overseas/tw-customs/types";
import type { ListItem } from "./item-list";
import { loadLatestStateNote, twItemTerms, twMatch, twMojLinks } from "./tw-trade";
import { TW_CUSTOMS_AD_PAGE, TW_CUSTOMS_LABEL, TW_CUSTOMS_SITE_KO, TW_CUSTOMS_SOURCE, twcCountriesKo, twcDutyKo } from "./tw-customs-view";

export { TW_CUSTOMS_SOURCE, TW_CUSTOMS_SITE_KO } from "./tw-customs-view";
export const TWC_RUN_SOURCE = "regulation-overseas-tw-customs";
const TABLE_DOCS = "regulation_overseas_docs";
const TABLE_MEASURES = "regulation_overseas_measures";
/** --baseline 제목 검색에서 단어마다 볼 쪽 상한 */
const SEARCH_MAX_PAGES = 3;
/** 매일 업무 공고를 볼 쪽 상한(담당자 결정). 여기서 멈추면 실행 기록에 "공고 5쪽까지만 봄" */
export const NOTICE_MAX_PAGES = 5;

export const TWC_KIND = {
  notice: "대만 세관 공고",
  draft: "대만 세관 규칙 초안",
} as const;
/** 반덤핑·상계관세 줄 종류: "대만 반덤핑 조사"·"대만 반덤핑 부과"·"대만 반덤핑 연장·종료"(상계관세도 같은 꼴) */
export const twcAdKind = (duty: string, what: "조사" | "부과" | "연장·종료") => `대만 ${twcDutyKo(duty)} ${what}`;

/** 수입 규제 말(초안 회신 목록: 우리 품목이 아니어도 남김) */
const IMPORT_RULE = /(進口|輸入).{0,8}(管制|限制|禁止|檢驗|檢疫|許可)|關稅配額|反傾銷|平衡稅|特別防衛|稅則/;

// ---------- 반덤핑·상계관세 ----------

export type TwcStatus = "조사 중" | "부과 중" | "종료";
export type AdCase = { duty: "反傾銷稅" | "平衡稅"; goods: string; countries: string[]; status: TwcStatus; rate: string; startOn: string | null; endOn: string | null; latest: TwcEvent | null; url: string };

const END = /落日|停止課徵|不課徵|結案|不進行調查|終止調查|撤回/;
const IMPOSE = /課徵(反傾銷|平衡)稅|繼續課徵|採行(反傾銷|平衡)措施|臨時課徵/;
/** "自114.7.3至119.7.2…", "自115.12.09起至120.12.08日止" → 기간 */
export function periodOf(s: string): { startOn: string | null; endOn: string | null } {
  const m = s.match(/自\s*([\d.年月]+日?)\s*(?:起)?\s*至\s*([\d.年月]+日?)/);
  return m ? { startOn: rocToIso(m[1]), endOn: rocToIso(m[2]) } : { startOn: null, endOn: null };
}
/** 근년 사건 표의 단계들(최신 먼저) → 상태·기간 */
export function caseStatus(events: readonly TwcEvent[]): { status: TwcStatus; startOn: string | null; endOn: string | null; rate: string } {
  const e0 = events[0];
  if (e0 && END.test(e0.summary) && !/繼續課徵/.test(e0.summary)) return { status: "종료", startOn: null, endOn: null, rate: "" };
  for (const e of events) {
    if (END.test(e.summary) && !/繼續課徵/.test(e.summary)) break;
    if (IMPOSE.test(e.summary)) return { status: "부과 중", ...periodOf(e.summary), rate: e.summary.match(/稅率為\s*([\d.%~～、，,\s]+%)/)?.[1]?.replace(/\s+/g, "") ?? "" };
  }
  return { status: "조사 중", startOn: null, endOn: null, rate: "" };
}

/** 표 4개 → 사건 목록(같은 물품·나라·종류는 상태 우선순위 조사 중 > 현행 부과 > 근년 표로 합침) */
export function adCases(t: { current: readonly TwcCurrent[]; investigating: readonly TwcCase[]; recentAd: readonly TwcCase[]; recentCvd: readonly TwcCase[] }, urls: Partial<Record<TwcTable, string>>): AdCase[] {
  const out: AdCase[] = [];
  for (const c of t.current)
    out.push({ duty: "反傾銷稅", goods: c.goods, countries: c.countries, status: "부과 중", rate: c.rate, startOn: c.startOn, endOn: c.endOn, latest: c.notice ? { date: "", summary: `현행 부과(${c.period})`, notice: c.notice } : null, url: urls.current ?? TW_CUSTOMS_AD_PAGE });
  for (const c of t.investigating) out.push({ duty: "反傾銷稅", goods: c.goods, countries: c.countries, status: "조사 중", rate: "", startOn: null, endOn: null, latest: c.events[0] ?? null, url: urls["investigating-ad"] ?? TW_CUSTOMS_AD_PAGE });
  for (const [list, duty, u] of [[t.recentAd, "反傾銷稅", urls["recent-ad"]], [t.recentCvd, "平衡稅", urls["recent-cvd"]]] as const)
    for (const c of list) out.push({ duty, goods: c.goods, countries: c.countries, ...caseStatus(c.events), latest: c.events[0] ?? null, url: u ?? TW_CUSTOMS_AD_PAGE });
  return out;
}

export type TwcMeasureRow = {
  id?: number;
  source: "tw-customs";
  hs6: string;
  origin: string; // 대상국 원문 "中國大陸·韓國"
  measure_type: string; // "조사 중:反傾銷稅"
  measure_name: string; // 反傾銷稅 / 平衡稅
  measure_origin: string; // 사건 물품 이름
  goods_desc: string;
  regulation_id: string; // 최근 공고 번호
  celex: string;
  rate: string;
  start_on: string | null;
  end_on: string | null;
  is_active: boolean;
  first_seen_at?: string;
  last_seen_at: string;
};
/** 같은 사건(상태는 빼고): 종류 + 우리 품목 HS6 + 대상국 */
const measureKey = (m: Pick<TwcMeasureRow, "measure_name" | "hs6" | "origin">) => `${m.measure_name}|${m.hs6}|${m.origin}`;
const countriesKey = (c: readonly string[]) => [...c].sort().join("·");
const STATUS_RANK: Record<TwcStatus, number> = { "조사 중": 3, "부과 중": 2, 종료: 1 };

// ---------- 문서 줄·계획 ----------

export type TwcDocRow = {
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
export type TwcPlan = {
  docs: TwcDocRow[];
  measureInserts: TwcMeasureRow[];
  measureUpdates: { id: number; cols: Partial<TwcMeasureRow> }[];
  counts: { adCases: number; adHits: number; notices: number; noticeTargets: number; drafts: number; draftTargets: number };
  missingHant: string[];
};
type TradeCase = { title: string; url: string };

/** 계획(순수). adMemoryOnly = 첫 실행·--baseline(반덤핑은 기억만, 줄 없음). baseline = 공고·초안을 기준 등록(알림 없음) */
export function planTwCustoms(opts: {
  cases: readonly AdCase[] | null; // 반덤핑 표를 이번에 받지 않았으면 null
  measures: readonly TwcMeasureRow[];
  notices: readonly TwcListRow[];
  drafts: readonly TwcListRow[];
  items: readonly ListItem[];
  known: ReadonlySet<string>;
  mojLaws: readonly { title: string; url: string }[];
  tradeCases: readonly TradeCase[];
  adMemoryOnly: boolean;
  baseline: boolean;
  now: string;
}): TwcPlan {
  const { terms, missing } = twItemTerms(opts.items);
  const plan: TwcPlan = { docs: [], measureInserts: [], measureUpdates: [], counts: { adCases: opts.cases?.length ?? 0, adHits: 0, notices: 0, noticeTargets: 0, drafts: 0, draftTargets: 0 }, missingHant: missing };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date(opts.now));
  const keys = new Set<string>();
  const push = (d: Omit<TwcDocRow, "source" | "country" | "effective_on" | "first_seen_at" | "last_seen_at">, day: string | null) => {
    if (opts.known.has(d.doc_key) || keys.has(d.doc_key)) return;
    if (isPersonalDisposition(d.title)) return; // 한 번 더(어댑터가 이미 거름)
    keys.add(d.doc_key);
    plan.docs.push({
      ...d,
      source: TW_CUSTOMS_SOURCE,
      country: "TW",
      effective_on: null,
      matched_terms: [...new Set([...d.matched_terms, ...(opts.baseline ? [TW_CUSTOMS_LABEL.baseline] : [])])],
      first_seen_at: opts.baseline && day ? new Date(`${day}T09:00:00+08:00`).toISOString() : opts.now,
      last_seen_at: opts.now,
    });
  };

  // 1. 반덤핑·상계관세(우리 품목 사건만 기억)
  if (opts.cases) {
    const current = new Map<string, { row: TwcMeasureRow; c: AdCase; itemNos: number[]; names: string[] }>();
    for (const c of opts.cases) {
      const m = twMatch(c.goods, [], terms);
      if (!m.itemNos.length) continue;
      plan.counts.adHits += 1;
      for (const no of m.itemNos) {
        const hs6 = terms.find((t) => t.no === no)?.hs6 ?? "";
        const row: TwcMeasureRow = {
          source: "tw-customs",
          hs6,
          origin: countriesKey(c.countries),
          measure_type: `${c.status}:${c.duty}`,
          measure_name: c.duty,
          measure_origin: c.goods,
          goods_desc: c.goods,
          regulation_id: c.latest?.notice ?? "",
          celex: "",
          rate: c.rate,
          start_on: c.startOn,
          end_on: c.endOn,
          is_active: c.status !== "종료",
          last_seen_at: opts.now,
        };
        const k = measureKey(row);
        const prev = current.get(k);
        // 같은 사건이 여러 표에 있으면 상태 우선순위(조사 중 > 부과 중 > 종료), 세율·기간은 있는 쪽, 최근 공고는 더 늦은 것
        if (!prev || STATUS_RANK[c.status] > STATUS_RANK[prev.c.status]) {
          const merged = prev ? { ...row, rate: row.rate || prev.row.rate, start_on: row.start_on ?? prev.row.start_on, end_on: row.end_on ?? prev.row.end_on } : row;
          current.set(k, { row: merged, c, itemNos: [no], names: m.names });
        } else {
          if (!prev.row.rate && row.rate) prev.row.rate = row.rate;
          if ((c.latest?.date ?? "") > (prev.c.latest?.date ?? "")) {
            prev.row.regulation_id = row.regulation_id;
            prev.c = { ...prev.c, latest: c.latest };
          }
        }
      }
    }
    const stored = new Map(opts.measures.map((m) => [measureKey(m), m]));
    const adDoc = (k: string, row: TwcMeasureRow, c: AdCase, itemNos: number[], names: string[], what: "조사" | "부과" | "연장·종료", change: string) => {
      const same = opts.tradeCases.filter((t) => t.title.includes(c.goods));
      const latest = c.latest;
      push(
        {
          doc_key: `twc-ad:${k}@${row.regulation_id || latest?.date || today}@${change}`,
          title: `${c.goods} ${c.duty}案（${c.countries.join("、")}）`,
          doc_type: twcAdKind(c.duty, what),
          issuer: "財政部",
          published_on: latest?.date || today,
          date_basis: latest?.date ? "공고일" : FOUND_DATE,
          url: c.url,
          item_nos: itemNos,
          matched_terms: [...names, c.status, ...(same.length ? [TW_CUSTOMS_LABEL.sameCase] : [])],
          summary: [
            `사건 물품: ${c.goods}`,
            `대상국: ${twcCountriesKo(row.origin)}`,
            `상태: ${c.status}${change !== "new" ? ` (${change})` : ""}`,
            latest ? `최근 공고: ${[latest.date, latest.summary].filter(Boolean).join(" ")}${latest.notice ? ` (${latest.notice})` : ""}` : "",
            row.rate ? `세율: ${row.rate}` : "",
            row.start_on || row.end_on ? `기간: ${row.start_on ?? ""} ~ ${row.end_on ?? ""}` : "",
            "HS 번호는 원문 공고에서 확인",
            ...same.map((t) => `같은 사건(국제무역서): ${t.title} (${t.url})`),
          ]
            .filter(Boolean)
            .join("\n"),
        },
        latest?.date ?? null,
      );
    };
    const whatOf = (status: TwcStatus, summary = ""): "조사" | "부과" | "연장·종료" =>
      status === "종료" || /繼續課徵|延長|落日|屆滿/.test(summary) ? "연장·종료" : status === "부과 중" ? "부과" : "조사";
    for (const [k, { row, c, itemNos, names }] of current) {
      const before = stored.get(k);
      if (!before) {
        if (c.status === "종료") continue; // 이미 끝난 옛 사건은 기억하지 않음
        plan.measureInserts.push({ ...row, first_seen_at: opts.now });
        if (!opts.adMemoryOnly) adDoc(k, row, c, itemNos, names, whatOf(c.status), "new");
        continue;
      }
      const cols: Partial<TwcMeasureRow> = { last_seen_at: opts.now };
      const changes: string[] = [];
      const beforeStatus = before.measure_type.split(":")[0];
      if (beforeStatus !== c.status || before.is_active !== row.is_active) {
        cols.measure_type = row.measure_type;
        cols.is_active = row.is_active;
        changes.push(`${beforeStatus} → ${c.status}`);
      }
      if (before.regulation_id !== row.regulation_id && row.regulation_id) {
        cols.regulation_id = row.regulation_id;
        changes.push("새 공고");
      }
      if (before.rate !== row.rate && row.rate) {
        cols.rate = row.rate;
        changes.push("세율 바뀜");
      }
      if ((before.end_on ?? null) !== (row.end_on ?? null) && row.end_on) {
        cols.start_on = row.start_on;
        cols.end_on = row.end_on;
        changes.push((row.end_on ?? "") > (before.end_on ?? "") ? "기간 연장" : "기간 바뀜");
      }
      plan.measureUpdates.push({ id: before.id!, cols });
      if (changes.length && !opts.adMemoryOnly) adDoc(k, row, c, itemNos, names, whatOf(c.status, c.latest?.summary), changes.join("·"));
    }
  }

  // 2. 업무 공고(제목에 우리 품목 번체 이름·HS)
  plan.counts.notices = opts.notices.length;
  for (const n of opts.notices) {
    if (isPersonalDisposition(n.title)) continue;
    plan.counts.noticeTargets += 1;
    const m = twMatch(n.title, hsInText(n.title), terms);
    if (!m.itemNos.length) continue;
    const moj = twMojLinks(n.title, opts.mojLaws);
    push(
      {
        doc_key: `twc-notice:${n.id}`,
        title: n.title,
        doc_type: TWC_KIND.notice,
        issuer: n.unit || "關務署",
        published_on: n.date,
        date_basis: n.date ? "공고일" : null,
        url: n.url,
        item_nos: m.itemNos,
        matched_terms: [...m.names, ...m.codes.map((c) => `HS ${c}`)],
        summary: [
          `공고 날짜: ${n.date ?? "-"}`,
          `발신: ${n.unit || "關務署"}`,
          m.names.length ? `품목 이름: ${m.names.join(", ")}` : "",
          m.codes.length ? `HS: ${m.codes.join(", ")}` : "",
          "원문은 關務署 화면에서 확인(첨부는 받지 않음)",
          ...moj.map((l) => `같은 법령 개정(대만 法規資料庫): ${l.title} (${l.url})`),
        ]
          .filter(Boolean)
          .join("\n"),
      },
      n.date,
    );
  }

  // 3. 법규 예고 의견 종합 회신(우리 품목 또는 수입 규제)
  plan.counts.drafts = opts.drafts.length;
  for (const d of opts.drafts) {
    if (isPersonalDisposition(d.title)) continue;
    plan.counts.draftTargets += 1;
    const m = twMatch(d.title, hsInText(d.title), terms);
    const rule = IMPORT_RULE.test(d.title);
    if (!m.itemNos.length && !rule) continue;
    const moj = twMojLinks(d.title, opts.mojLaws);
    push(
      {
        doc_key: `twc-draft:${d.id}`,
        title: d.title,
        doc_type: TWC_KIND.draft,
        issuer: "財政部",
        published_on: d.date,
        date_basis: d.date ? "공고일" : null,
        url: d.url,
        item_nos: m.itemNos,
        matched_terms: [...m.names, ...(rule ? ["수입 규제"] : [])],
        summary: [
          `회신 날짜: ${d.date ?? "-"}`,
          "법규 예고 의견 종합 회신표(關務署)",
          m.names.length ? `품목 이름: ${m.names.join(", ")}` : "관련 품목: 원문에서 확인(수입 규제 말이 걸림)",
          ...moj.map((l) => `같은 법령 개정(대만 法規資料庫): ${l.title} (${l.url})`),
        ]
          .filter(Boolean)
          .join("\n"),
      },
      d.date,
    );
  }
  return plan;
}

// ---------- 상태 ----------

/** 상태 = 본 공고 id(1~2쪽), 본 회신 id, 반덤핑 표 4개의 發布日期 */
export type TwcState = { notices: string[]; drafts: string[]; adDates: Partial<Record<TwcTable, string>> };
const STATE_MARK = " | STATE:";
export function twcStateFromNote(note: string | null | undefined): TwcState | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    if (!v || !Array.isArray(v.notices)) return null;
    return { notices: v.notices.map(String), drafts: Array.isArray(v.drafts) ? v.drafts.map(String) : [], adDates: v.adDates && typeof v.adDates === "object" ? v.adDates : {} };
  } catch {
    return null;
  }
}
export const twcNoteWithState = (text: string, s: TwcState) => `${text}${STATE_MARK}${JSON.stringify(s)}`;

// ---------- 읽기·저장 ----------

async function loadKnown(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", TW_CUSTOMS_SOURCE).limit(10_000);
  if (error) throw new Error(`세관 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
async function loadMeasures(db: SupabaseClient): Promise<TwcMeasureRow[]> {
  const { data, error } = await db
    .from(TABLE_MEASURES)
    .select("id, source, hs6, origin, measure_type, measure_name, measure_origin, goods_desc, regulation_id, celex, rate, start_on, end_on, is_active, last_seen_at")
    .eq("source", TW_CUSTOMS_SOURCE);
  if (error) throw new Error(`세관 반덤핑 기억 읽기 실패: ${error.message}`);
  return (data ?? []).map((r) => ({ ...(r as unknown as TwcMeasureRow), start_on: r.start_on ? String(r.start_on).slice(0, 10) : null, end_on: r.end_on ? String(r.end_on).slice(0, 10) : null }));
}
async function loadMojLaws(db: SupabaseClient): Promise<{ title: string; url: string }[]> {
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "tw-moj").limit(200);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title ?? ""), url: String(r.url ?? "") }));
}
/** 최근 30일 안의 국제무역서 반덤핑 공고(같은 사건이면 서로 연결, 메일은 한 번만) */
async function loadTradeCases(db: SupabaseClient, now: string): Promise<TradeCase[]> {
  const since = new Date(new Date(now).getTime() - 30 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url").eq("source", "tw-trade").eq("doc_type", "대만 반덤핑·세이프가드").gte("first_seen_at", since).limit(200);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title ?? ""), url: String(r.url ?? "") }));
}

export class TwcMigrationMissingError extends Error {}
export async function saveTwCustomsPlan(db: SupabaseClient, plan: TwcPlan): Promise<void> {
  const check = (msg: string) => {
    if (/source_check|violates check constraint/i.test(msg)) throw new TwcMigrationMissingError(`출처 제약에 tw-customs 가 없음(migration 전): ${msg}`);
  };
  // 문서 줄을 먼저(출처 제약에 걸리면 반덤핑 기억도 넣지 않은 채 멈춘다)
  if (plan.docs.length) {
    const { error } = await db.from(TABLE_DOCS).insert(plan.docs);
    if (error) {
      check(error.message);
      throw new Error(`세관 줄 저장 실패: ${error.message}`);
    }
  }
  if (plan.measureInserts.length) {
    const { error } = await db.from(TABLE_MEASURES).insert(plan.measureInserts);
    if (error) {
      check(error.message);
      throw new Error(`세관 반덤핑 기억 저장 실패: ${error.message}`);
    }
  }
  for (const u of plan.measureUpdates) {
    const { error } = await db.from(TABLE_MEASURES).update(u.cols).eq("id", u.id);
    if (error) throw new Error(`세관 반덤핑 기억 고침 실패: ${error.message}`);
  }
}

export type TwCustomsRunResult = { skipped: string | null; calls: number; seconds: number; plan: TwcPlan | null; errors: string[] };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 반덤핑 표 4개 받기 */
async function fetchAd(adapter: TwCustomsAdapter, index: readonly TwcIndexRow[]): Promise<AdCase[]> {
  const urls: Partial<Record<TwcTable, string>> = {};
  for (const r of index) {
    const t = adTableOf(r.title);
    if (t && !urls[t]) urls[t] = r.url;
  }
  const current = urls.current ? await adapter.current(urls.current) : [];
  const investigating = urls["investigating-ad"] ? await adapter.cases(urls["investigating-ad"]) : [];
  const recentAd = urls["recent-ad"] ? await adapter.cases(urls["recent-ad"]) : [];
  const recentCvd = urls["recent-cvd"] ? await adapter.cases(urls["recent-cvd"]) : [];
  return adCases({ current, investigating, recentAd, recentCvd }, urls);
}
const adDatesOf = (index: readonly TwcIndexRow[]) => {
  const out: Partial<Record<TwcTable, string>> = {};
  for (const r of index) {
    const t = adTableOf(r.title);
    if (t && r.date) out[t] = r.date;
  }
  return out;
};

/**
 * 한 번 실행. baseline = 올해 이력(반덤핑은 기억만, 업무 공고는 품목 번체 이름 제목 검색, 회신은 1쪽 중 since 이후) → 기준 등록.
 * 첫 실행(상태 없음)은 반덤핑 기억만 + 공고·회신 상태만. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀.
 */
export async function runTwCustomsCheck(opts: {
  db: SupabaseClient;
  adapter: TwCustomsAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  baseline?: { since: string };
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<TwCustomsRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: TwCustomsRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  let noticePages = 0;
  let noticeCapped = false;
  let state: TwcState | null = null;
  let prev: TwcState | null = null;
  try {
    const [notes, known, measures, mojLaws, tradeCases] = await Promise.all([
      loadLatestStateNote(opts.db, TWC_RUN_SOURCE),
      loadKnown(opts.db),
      loadMeasures(opts.db),
      loadMojLaws(opts.db),
      loadTradeCases(opts.db, now),
    ]);
    prev = twcStateFromNote(notes[0]?.note);
    // 지난 성공 실행 날짜(타이베이): 상태는 성공한 날만 남기므로 STATE 가 있는 최신 기록의 날짜
    const lastRunDay = prev && notes[0] ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date(notes[0].started_at)) : null;
    const baseline = Boolean(opts.baseline);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(startedAt);

    // 1. 반덤핑: 목차 1번, 표 날짜가 바뀌었거나 첫 실행·--baseline 이면 표 4개
    const index = await opts.adapter.adIndex();
    const adDates = adDatesOf(index);
    const adChanged = baseline || !prev || Object.entries(adDates).some(([t, d]) => prev!.adDates[t as TwcTable] !== d);
    const cases = adChanged ? await fetchAd(opts.adapter, index) : null;

    // 2. 업무 공고
    let notices: TwcListRow[] = [];
    let noticeState: string[] = [];
    if (baseline) {
      const names = [...new Set(twItemTerms(opts.items).terms.flatMap((t) => t.names))];
      for (const w of names) {
        const first = await opts.adapter.searchNotices(w, opts.baseline!.since, today, 1);
        notices.push(...first.rows);
        for (let p = 2; p <= Math.min(first.pages, SEARCH_MAX_PAGES); p++) notices.push(...(await opts.adapter.searchNotices(w, opts.baseline!.since, today, p)).rows);
      }
      const p1 = await opts.adapter.notices(1);
      noticeState = p1.rows.map((r) => r.id);
    } else {
      // 쪽 넘김(담당자 결정): 처분 줄을 버리기 전 그 쪽 모든 줄의 가장 이른 날짜(oldestDate)가 지난 성공 실행 날짜와 같거나 늦으면 다음 쪽도, 최대 5쪽.
      // 첫 실행(지난 실행 없음)은 1쪽만(상태만)
      const seen = new Set(prev?.notices ?? []);
      let rows: TwcListRow[] = [];
      for (let page = 1; page <= NOTICE_MAX_PAGES; page++) {
        const l = await opts.adapter.notices(page);
        noticePages = page;
        rows = [...rows, ...l.rows];
        const more = Boolean(lastRunDay && l.oldestDate && l.oldestDate >= lastRunDay && page < l.pages);
        if (!more) break;
        if (page === NOTICE_MAX_PAGES) noticeCapped = true;
      }
      noticeState = rows.map((r) => r.id);
      notices = prev ? rows.filter((r) => !seen.has(r.id)) : []; // 첫 실행은 상태만
    }
    notices = notices.filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i);

    // 3. 법규 예고 의견 종합 회신 1쪽
    const d1 = await opts.adapter.drafts();
    const seenD = new Set(prev?.drafts ?? []);
    const drafts = baseline ? d1.rows.filter((r) => (r.date ?? "") >= opts.baseline!.since) : prev ? d1.rows.filter((r) => !seenD.has(r.id)) : [];

    result.plan = planTwCustoms({ cases, measures, notices, drafts, items: opts.items, known, mojLaws, tradeCases, adMemoryOnly: baseline || !prev, baseline, now });
    state = { notices: noticeState, drafts: d1.rows.map((r) => r.id), adDates };
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun) {
      try {
        await saveTwCustomsPlan(opts.db, result.plan);
      } catch (e) {
        if (e instanceof TwcMigrationMissingError) {
          result.skipped = e.message;
          opts.log(`${TW_CUSTOMS_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw e;
      }
    }
  } catch (e) {
    result.errors.push(errText(e)); // 막힘(TwCustomsStopError) 포함
    state = null; // 실패한 날은 상태를 넘기지 않는다(다음에 같은 줄을 다시 본다)
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const mode = opts.baseline ? `기준 등록(${opts.baseline.since} 이후)` : prev ? "매일" : "첫 실행(반덤핑 기억·상태만)";
  const text = p
    ? `${mode}, 요청 ${result.calls}번, ${result.seconds}초, 반덤핑 사건 ${p.counts.adCases}(우리 품목 ${p.counts.adHits}, 기억 +${p.measureInserts.length}·고침 ${p.measureUpdates.length}), ` +
      `업무 공고 ${p.counts.noticeTargets}줄${noticePages ? `(${noticePages}쪽)` : ""}, 회신 ${p.counts.draftTargets}줄, 새 줄 ${p.docs.length}` +
      (noticeCapped ? `, 공고 ${NOTICE_MAX_PAGES}쪽까지만 봄` : "") +
      (p.missingHant.length ? `, 번체 표에 없는 글자: ${p.missingHant.join("")}` : "")
    : `요청 ${result.calls}번, 계획 없음`;
  const note = state && !result.errors.length ? twcNoteWithState(text, state) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${TW_CUSTOMS_SITE_KO} [${TW_CUSTOMS_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
