// 미국 무역위원회 조사 현황(참고, 2026-12-06 46단계): USITC IDS 파일에서 우리 품목의 수입 피해 조사를 모아
// regulation_overseas_cases 와 비교·저장한다. 해외 확인(overseas-check.ts)이 us-itc 사이트에서 부른다.
// - 매일: HEAD 1번(Last-Modified) → 지난 성공 실행의 값과 같고 품목 목록도 같으면 끝. 다르면 파일 1번(약 37MB, 10초 간격 지킴).
//   지난 값은 실행 기록(collection_runs regulation-overseas-us-itc 의 note "ITC 갱신 <값>", "품목목록 <값>")에서 읽는다.
// - 품목 맞추기 규칙: us-itc-view.ts(미국 제목용 이름, 요소 UAN 제외, salt·glucose 안 씀).
// - 비교(조사 ID 기준): 새 조사, 상태 바뀜, 단계 바뀜, 결정일·표결일 바뀜 → regulation_overseas_docs 에 한 줄(source us-itc,
//   문서 종류 "미국 무역위원회 새 조사 / 상태 변경 / 일정 변경", 제목은 한국어로 만든다 — 번역하지 않음).
//   처음(표에 줄이 없을 때)은 기준 저장만(문서 줄 없음). 파일에서 사라지거나 품목이 빠진 줄은 끈다(문서 줄 없음).
// - 담당자·참가자 칸은 어댑터가 읽을 때 버린다. 상무부 명령 날짜는 "부과 중" 판단에 쓰지 않는다(orders_summary 참고 글자만).

import { FOUND_DATE } from "./overseas-dates";
import { BROAD_LABEL, broadKeepItcChemical } from "./chem-broad";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SiteStopError, type ItcCase, type OverseasSiteAdapter, type PoliteClient } from "../_adapters/overseas";
import { itcCaseUrl } from "../_adapters/overseas/us-itc";
import type { ListItem } from "./item-list";
import { itemOverseasTerms } from "./overseas-names";
import { ITC_NAME_OFF, ITC_TITLE_NAMES, itcCaseKo, itcStatusKo, itcTitleHas } from "./us-itc-view";

export const CASES_TABLE = "regulation_overseas_cases";
export const US_ITC_RUN_SOURCE = "regulation-overseas-us-itc";
/** 바뀐 조사 문서 줄의 문서 종류(doc_type) */
export const ITC_DOC_KIND = { 새조사: "미국 무역위원회 새 조사", 상태: "미국 무역위원회 상태 변경", 일정: "미국 무역위원회 일정 변경" } as const;
export const ITC_ISSUER = "U.S. International Trade Commission";

export type ItcState = { lastModified: string | null; itemKey: string | null };

/** 품목마다 미국 제목 검색어(기본 영어 이름 + 미국 제목용 이름, salt·glucose 품목은 없음) */
export function itcTerms(items: ListItem[]): { no: number; nameKo: string; terms: string[] }[] {
  return items.map((it) => {
    if (ITC_NAME_OFF.includes(it.no)) return { no: it.no, nameKo: it.nameKo, terms: [] };
    const seen = new Set<string>();
    const terms = [...itemOverseasTerms(it, "en"), ...(it.custom ? [] : (ITC_TITLE_NAMES[it.no] ?? []))].filter((t) => {
      const k = t.toLowerCase().trim();
      return k && !seen.has(k) && (seen.add(k), true);
    });
    return { no: it.no, nameKo: it.nameKo, terms };
  });
}

/** 품목 목록 열쇠(짧은 해시). 품목·이름이 바뀌면 파일이 같아도 다시 받는다 */
export function itemKeyOf(list: { no: number; terms: string[] }[]): string {
  let h = 5381;
  // "broad1": 58단계 화학 전반 규칙을 붙인 표시(규칙이 바뀌면 파일이 같아도 한 번 다시 받는다)
  for (const ch of ["broad1", ...list.map((l) => `${l.no}:${l.terms.join("/")}`)].join(",")) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

export type MatchedCase = ItcCase & { itemNos: number[]; matchedTerms: string[] };

export function matchCases(cases: ItcCase[], items: ListItem[]): MatchedCase[] {
  const terms = itcTerms(items);
  const out: MatchedCase[] = [];
  for (const c of cases) {
    const itemNos: number[] = [];
    const matched: string[] = [];
    for (const t of terms) {
      const hit = t.terms.find((x) => itcTitleHas(c.title, x));
      if (!hit) continue;
      itemNos.push(t.no);
      if (!matched.includes(hit)) matched.push(hit);
    }
    if (itemNos.length) out.push({ ...c, itemNos, matchedTerms: matched });
    // 화학 전반(58단계): 우리 품목이 없어도 품목군 CH(화학·의약) 조사는 남긴다. 의약·비화학·플라스틱 제품은 뺀다(chem-broad.ts)
    else if (c.productGroup === "CH" && broadKeepItcChemical(c.title).keep) out.push({ ...c, itemNos: [], matchedTerms: [BROAD_LABEL] });
  }
  return out;
}

export async function loadItcState(db: SupabaseClient): Promise<ItcState> {
  const { data, error } = await db
    .from("collection_runs")
    .select("note")
    .eq("source", US_ITC_RUN_SOURCE)
    .eq("success", true)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`미국 무역위원회 실행 기록 읽기 실패: ${error.message}`);
  const note = String(data?.[0]?.note ?? "");
  return { lastModified: note.match(/ITC 갱신 ([^,\s]+)/)?.[1] ?? null, itemKey: note.match(/품목목록 ([^,\s]+)/)?.[1] ?? null };
}

export type ItcCollect = {
  lastModified: string; // HEAD Last-Modified(ISO). 없으면 빈 글자(그날은 늘 받는다)
  itemKey: string;
  skipped: boolean; // 갱신 시각·품목 목록이 지난번과 같아 파일을 받지 않음
  fileDate: string;
  total: number; // 파일 전체 조사 수
  injury: number; // 그중 수입 피해 조사
  cases: MatchedCase[];
};

/** 조회(DB 없음). SiteStopError 는 그대로 던진다. */
export async function collectItc(adapter: OverseasSiteAdapter, client: PoliteClient, items: ListItem[], state: ItcState | null): Promise<ItcCollect> {
  if (!adapter.casesLastModified || !adapter.fetchCases) throw new Error("미국 무역위원회 어댑터가 아닙니다");
  const itemKey = itemKeyOf(itcTerms(items));
  let lastModified = "";
  try {
    lastModified = await adapter.casesLastModified(client);
  } catch (e) {
    if (e instanceof SiteStopError) throw e;
    // HEAD 가 실패하면 파일을 받아 본다(바뀐 날만 받기를 못 할 뿐)
    lastModified = "";
  }
  const out: ItcCollect = { lastModified, itemKey, skipped: false, fileDate: "", total: 0, injury: 0, cases: [] };
  if (lastModified && state && state.lastModified === lastModified && state.itemKey === itemKey) {
    out.skipped = true;
    return out;
  }
  const file = await adapter.fetchCases(client);
  out.fileDate = file.fileDate;
  out.total = file.total;
  out.injury = file.cases.length;
  out.cases = matchCases(file.cases, items);
  return out;
}

type DbRow = {
  id: number;
  investigation_id: number;
  case_id: number;
  inv_no: string;
  title: string;
  countries: string[] | null;
  phase: string;
  status: string;
  start_on: string | null;
  vote_on: string | null;
  determination_on: string | null;
  orders_summary: string | null;
  item_nos: number[];
  matched_terms: string[] | null;
  is_active: boolean;
};

/**
 * 106단계: 켜진 줄의 저장 칸(last_seen_at·is_active 빼고)이 이번 값과 모두 같은지. 같으면 한 번에 last_seen_at 만 고치고(한 줄씩 보내지 않음),
 * 하나라도 다르면 지금처럼 그 줄만 모든 칸을 고친다 → 저장 결과는 106단계 전과 같다.
 */
export function itcRowSame(old: DbRow, cols: { case_id: number; inv_no: string; title: string; countries: string[]; phase: string; status: string; start_on: string | null; vote_on: string | null; determination_on: string | null; orders_summary: string; item_nos: number[]; matched_terms: string[] }): boolean {
  const arr = (v: readonly unknown[] | null | undefined) => JSON.stringify(v ?? []);
  return (
    Number(old.case_id) === Number(cols.case_id) &&
    String(old.inv_no) === String(cols.inv_no) &&
    String(old.title) === String(cols.title) &&
    arr(old.countries) === arr(cols.countries) &&
    String(old.phase) === String(cols.phase) &&
    String(old.status) === String(cols.status) &&
    d10(old.start_on) === d10(cols.start_on) &&
    d10(old.vote_on) === d10(cols.vote_on) &&
    d10(old.determination_on) === d10(cols.determination_on) &&
    String(old.orders_summary ?? "") === String(cols.orders_summary ?? "") &&
    arr(old.item_nos) === arr(cols.item_nos) &&
    arr(old.matched_terms) === arr(cols.matched_terms)
  );
}

export type ItcPlanRow = MatchedCase & { change: "기준" | "새 조사" | "상태" | "일정" | "상태·일정" | null; before?: string };
export type ItcPlan = { firstRun: boolean; baseline: number; added: number; changed: number; same: number; off: number; rows: ItcPlanRow[] };

const d10 = (v: string | null | undefined) => (v ? String(v).slice(0, 10) : null);
const sched = (r: { vote_on: string | null; determination_on: string | null }) => `표결 ${d10(r.vote_on) ?? "-"}, 결정 ${d10(r.determination_on) ?? "-"}`;
const state = (r: { phase: string; status: string }) => `${r.phase} · ${itcStatusKo(r.status)}`;

/**
 * 비교하고(dry-run 이 아니면) 저장한다. 바뀐 조사는 해외 문서 줄로(처음 실행 제외).
 * partial: 품목을 줄인 시험 실행이면 끄지 않는다.
 */
export async function compareItc(
  db: SupabaseClient,
  collect: ItcCollect,
  items: ListItem[],
  opts: { dryRun: boolean; seenAt: string; today: string; partial?: boolean },
): Promise<{ plan: ItcPlan; docs: Record<string, unknown>[] }> {
  const { data, error } = await db
    .from(CASES_TABLE)
    .select("id, investigation_id, case_id, inv_no, title, countries, phase, status, start_on, vote_on, determination_on, orders_summary, item_nos, matched_terms, is_active")
    .eq("source", "us-itc");
  // dry-run 에서 표가 아직 없으면(적용 전) 빈 표로 본다(= 처음 기준 저장 모양)
  if (error && !opts.dryRun) throw new Error(`미국 무역위원회 조사 표 읽기 실패: ${error.message}`);
  const existing = (error ? [] : (data ?? [])) as DbRow[];
  const firstRun = existing.length === 0;
  // 화학 전반(58단계): 표에 관련 품목 없는 조사가 하나도 없으면, 이번에 처음 붙는 화학 전반 조사는 기준만(해외 문서 줄 없음)
  const broadFirst = !existing.some((r) => !((r.item_nos as number[] | null) ?? []).length);
  const byId = new Map(existing.map((r) => [Number(r.investigation_id), r]));
  const nameOf = new Map(items.map((i) => [i.no, i.nameKo]));
  const plan: ItcPlan = { firstRun, baseline: 0, added: 0, changed: 0, same: 0, off: 0, rows: [] };
  const docs: Record<string, unknown>[] = [];
  const inserts: Record<string, unknown>[] = [];
  const updates: { id: number; cols: Record<string, unknown> }[] = [];
  /** 106단계: 저장 칸이 모두 그대로인 켜진 줄 → last_seen_at 만 한 번에(200줄씩) */
  const touchOnly: number[] = [];
  const seen = new Set<number>();

  const doc = (kind: keyof typeof ITC_DOC_KIND, c: MatchedCase, title: string, publishedOn: string) => {
    docs.push({
      source: "us-itc",
      country: "US",
      doc_key: `${c.investigationId}@${kind}@${opts.today}`,
      title,
      doc_type: ITC_DOC_KIND[kind],
      issuer: ITC_ISSUER,
      published_on: publishedOn,
      date_basis: kind === "새조사" && publishedOn !== opts.today ? "조사 시작일" : FOUND_DATE,
      effective_on: null,
      url: itcCaseUrl(c.caseId, c.investigationId),
      item_nos: c.itemNos,
      matched_terms: c.matchedTerms,
      first_seen_at: opts.seenAt,
      last_seen_at: opts.seenAt,
    });
  };

  for (const c of collect.cases) {
    if (seen.has(c.investigationId)) continue;
    seen.add(c.investigationId);
    const old = byId.get(c.investigationId);
    const ko = itcCaseKo(c, c.itemNos.map((n) => nameOf.get(n) ?? String(n)));
    const cols = {
      case_id: c.caseId,
      inv_no: c.invNo,
      title: c.title,
      countries: c.countries,
      phase: c.phase,
      status: c.status,
      start_on: c.startOn,
      vote_on: c.voteOn,
      determination_on: c.determinationOn,
      orders_summary: c.ordersSummary,
      item_nos: c.itemNos,
      matched_terms: c.matchedTerms,
      last_seen_at: opts.seenAt,
      is_active: true,
    };
    const row: ItcPlanRow = { ...c, change: null };
    if (!old || !old.is_active) {
      if (old) updates.push({ id: old.id, cols });
      else inserts.push({ ...cols, source: "us-itc", investigation_id: c.investigationId, first_seen_at: opts.seenAt });
      if (firstRun || (broadFirst && c.itemNos.length === 0)) {
        row.change = "기준";
        plan.baseline += 1;
      } else {
        row.change = "새 조사";
        plan.added += 1;
        doc("새조사", c, `미국 무역위원회 새 조사: ${ko} — ${itcStatusKo(c.status)}${c.startOn ? `, ${c.startOn} 시작` : ""}`, c.startOn ?? opts.today);
      }
    } else {
      if (itcRowSame(old, cols)) touchOnly.push(old.id);
      else updates.push({ id: old.id, cols });
      const stChanged = old.phase !== c.phase || old.status !== c.status;
      const before = { vote_on: d10(old.vote_on), determination_on: d10(old.determination_on) };
      const after = { vote_on: c.voteOn, determination_on: c.determinationOn };
      const schChanged = sched(before) !== sched(after);
      if (stChanged || schChanged) {
        row.change = stChanged && schChanged ? "상태·일정" : stChanged ? "상태" : "일정";
        row.before = [stChanged ? state(old) : "", schChanged ? sched(before) : ""].filter(Boolean).join(" / ");
        plan.changed += 1;
        if (stChanged) doc("상태", c, `미국 무역위원회 상태 변경: ${ko} — ${state(old)} → ${state(c)}`, opts.today);
        if (schChanged) doc("일정", c, `미국 무역위원회 일정 변경: ${ko} — ${sched(before)} → ${sched(after)}`, opts.today);
      } else plan.same += 1;
    }
    plan.rows.push(row);
  }
  // 이번에 없는 켜진 줄(파일에서 사라짐·품목이 빠짐)은 끈다. 문서 줄은 만들지 않는다
  for (const old of opts.partial ? [] : existing) {
    if (!old.is_active || seen.has(Number(old.investigation_id))) continue;
    updates.push({ id: old.id, cols: { is_active: false } });
    plan.off += 1;
  }

  if (opts.dryRun) return { plan, docs };
  if (inserts.length) {
    const { error: e1 } = await db.from(CASES_TABLE).insert(inserts);
    if (e1) throw new Error(`미국 무역위원회 조사 저장 실패: ${e1.message}`);
  }
  for (const u of updates) {
    const { error: e2 } = await db.from(CASES_TABLE).update(u.cols).eq("id", u.id);
    if (e2) throw new Error(`미국 무역위원회 조사 고침 실패: ${e2.message}`);
  }
  // 106단계: 그대로인 켜진 줄은 마지막 확인 시각만 한 번에(예전: 338줄을 한 줄씩 보내 약 90초)
  for (let i = 0; i < touchOnly.length; i += 200) {
    const { error: e4 } = await db.from(CASES_TABLE).update({ last_seen_at: opts.seenAt, is_active: true }).in("id", touchOnly.slice(i, i + 200));
    if (e4) throw new Error(`미국 무역위원회 조사 확인 시각 고침 실패: ${e4.message}`);
  }
  if (docs.length) {
    const { error: e3 } = await db.from("regulation_overseas_docs").upsert(docs, { onConflict: "source,doc_key", ignoreDuplicates: true });
    if (e3) throw new Error(`미국 무역위원회 변경 줄 저장 실패: ${e3.message}`);
  }
  return { plan, docs };
}

/** 실행 기록 note 에 넣는 부분. "ITC 갱신 …", "품목목록 …" 은 다음 실행이 읽는다(지우지 말 것) */
export function itcNote(c: ItcCollect | null, p: ItcPlan | null): string {
  if (!c) return "";
  const parts = [`ITC 갱신 ${c.lastModified || "-"}`, `품목목록 ${c.itemKey}`];
  if (c.skipped) parts.push("갱신 없음(파일 받지 않음)");
  else parts.push(`파일 ${c.total}건(수입 피해 ${c.injury}건, 파일 날짜 ${c.fileDate || "-"})`, `걸린 조사 ${c.cases.length}건`);
  if (p) parts.push(p.firstRun ? `기준 저장 ${p.baseline}` : `새 조사 ${p.added} · 바뀜 ${p.changed} · 그대로 ${p.same} · 끔 ${p.off}`);
  return parts.join(", ");
}
