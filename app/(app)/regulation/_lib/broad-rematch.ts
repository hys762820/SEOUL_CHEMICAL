// 화학 전반 줄 다시 맞추기(2026-12-08, 58단계): 화면에서 품목을 더하면, 관련 품목 없이 남겨 둔 "화학 전반" 줄을
// 새 품목 이름·HS 로 다시 맞춰 관련 품목을 채운다. 외부 요청 없음(DB 만). 서버에서만 쓴다.
// - 해외 문서(regulation_overseas_docs, 켜진 줄, item_nos 빈 값): 사이트 언어의 품목 이름(itemOverseasTerms)으로 제목을 본다.
//   인도 관보는 이름 + HS(egazetteItemHits), 베트남 전자관보는 베트남어·영어 이름 + HS(congbaoItemHits, 63단계), KOTRA 는 한글 이름(kotraNameHit).
// - 미국 무역위원회 조사(regulation_overseas_cases, 켜진 줄, item_nos 빈 값): 미국 제목 이름(itcTerms).
// - 전자관보 화학 원료 공고(regulation_gazette_notices, item_nos 빈 값, matched_terms 에 "화학 전반"): 한글 이름.
//   걸리면 표의 관련 품목만 채운다(변경 내역 줄은 이미 지난 일이라 그대로 둔다).
// 이미 지난 줄이라 변경 내역·메일·카드 "새 문서"에는 새로 넣지 않는다(화면 목록의 관련 품목만 바뀐다).
// 110단계 3번(2026-12-11): 고치기 전에 고친 줄과 원래 matched_terms 를 기록표에 "화학 전반 맞추기" 한 줄로 남기고(기록을 못 남기면 고치지 않음),
// 그 품목을 빼면 undoBroadRematch 가 이 기록으로 되돌린다(규칙은 rematch-record.ts).

import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_BY_SOURCE, type OverseasSource } from "../_adapters/overseas/common";
import { isKotraSource } from "../_adapters/overseas/kotra/types";
import { BROAD_LABEL } from "./chem-broad";
import { GAZETTE_TABLE } from "./gazette-view";
import type { ListItem } from "./item-list";
import { kotraItemNames, kotraNameHit } from "./kotra-match";
import { OVERSEAS_TABLE, egazetteItemHits, titleHas } from "./overseas-check";
import { itemOverseasTerms } from "./overseas-names";
import { itcTerms } from "./us-itc";
import { itcTitleHas } from "./us-itc-view";
import { congbaoItemHits } from "./vn-congbao";
import { SETTING_LOG_TABLE } from "./item-settings";
import { REMATCH_ACTION, REMATCH_TABLES, decodeRematchRecord, encodeRematchRecord, mergeRematchRecords, undoRematchUpdate } from "./rematch-record";

export type RematchRow = { table: string; id: number; title: string; terms: string[]; /** 고치기 전 matched_terms */ before: string[] };
export type RematchPlan = { docs: RematchRow[]; cases: RematchRow[]; gazette: RematchRow[] };

/** 제목 하나가 새 품목에 걸리는지(출처 규칙대로). 걸린 말 목록, 안 걸리면 빈 목록 */
export function rematchTerms(source: string, title: string, item: ListItem): string[] {
  if (source === "in-egazette") return egazetteItemHits(title, [item]).flatMap((h) => h.terms);
  // 베트남 정부 전자관보(63단계): 매일 확인과 같은 규칙(베트남어·영어 이름·HS, vn-congbao.ts)
  if (source === "vn-congbao") return congbaoItemHits(title, "", [item]).flatMap((h) => h.terms);
  if (isKotraSource(source)) return kotraItemNames([item]).filter((n) => kotraNameHit(title, n.name)).map((n) => n.name);
  const lang = SITE_BY_SOURCE[source as OverseasSource]?.lang ?? "en";
  if (lang === "ko") return kotraItemNames([item]).filter((n) => kotraNameHit(title, n.name)).map((n) => n.name);
  return itemOverseasTerms(item, lang).filter((t) => titleHas(title, t, lang));
}

/** 다시 맞출 줄 찾기(DB 읽기만) */
export async function planBroadRematch(db: SupabaseClient, item: ListItem): Promise<RematchPlan> {
  const out: RematchPlan = { docs: [], cases: [], gazette: [] };
  const docs = await db.from(OVERSEAS_TABLE).select("id, source, title, matched_terms").eq("is_active", true).eq("item_nos", "{}").limit(5000);
  if (docs.error) throw new Error(`해외 문서 읽기 실패: ${docs.error.message}`);
  for (const r of docs.data ?? []) {
    const terms = rematchTerms(String(r.source), String(r.title ?? ""), item);
    if (terms.length) out.docs.push({ table: OVERSEAS_TABLE, id: Number(r.id), title: String(r.title), terms, before: termsOf(r.matched_terms) });
  }
  const itc = itcTerms([item])[0]?.terms ?? [];
  if (itc.length) {
    const cases = await db.from("regulation_overseas_cases").select("id, title, matched_terms").eq("is_active", true).eq("item_nos", "{}").limit(5000);
    if (!cases.error) {
      for (const r of cases.data ?? []) {
        const terms = itc.filter((t) => itcTitleHas(String(r.title ?? ""), t));
        if (terms.length) out.cases.push({ table: "regulation_overseas_cases", id: Number(r.id), title: String(r.title), terms, before: termsOf(r.matched_terms) });
      }
    }
  }
  const names = kotraItemNames([item]);
  const gz = await db.from(GAZETTE_TABLE).select("id, title, matched_terms").eq("item_nos", "{}").limit(5000);
  if (!gz.error) {
    for (const r of gz.data ?? []) {
      if (!((r.matched_terms ?? []) as string[]).includes(BROAD_LABEL)) continue;
      const terms = names.filter((n) => kotraNameHit(String(r.title ?? ""), n.name)).map((n) => n.name);
      if (terms.length) out.gazette.push({ table: GAZETTE_TABLE, id: Number(r.id), title: String(r.title), terms, before: termsOf(r.matched_terms) });
    }
  }
  return out;
}

const termsOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/**
 * 찾은 줄의 관련 품목을 채운다(item_nos = [새 품목], 걸린 말 더함). 고친 줄 수.
 * 고치기 전에 기록표에 "화학 전반 맞추기"(고친 줄·원래 matched_terms)를 남긴다. 기록을 못 남기면 고치지 않고 오류를 던진다
 * (부르는 쪽 item-manage.ts addItem 이 "다음 매일 확인부터 새로 맞춥니다" 안내만 붙인다).
 */
export async function applyBroadRematch(db: SupabaseClient, item: ListItem, plan: RematchPlan, by: string): Promise<number> {
  const rows = [...plan.docs, ...plan.cases, ...plan.gazette];
  if (rows.length === 0) return 0;
  const { error: logError } = await db.from(SETTING_LOG_TABLE).insert({
    changed_by: by,
    item_no: item.no,
    action: REMATCH_ACTION,
    before_value: encodeRematchRecord(rows.map((r) => ({ table: r.table, id: r.id, before: r.before }))),
    after_value: `${rows.length}건`,
  });
  if (logError) throw new Error(`화학 전반 맞추기 기록 실패: ${logError.message}`);
  let n = 0;
  for (const r of rows) {
    const { error } = await db.from(r.table).update({ item_nos: [item.no], matched_terms: r.terms }).eq("id", r.id);
    if (error) throw new Error(`관련 품목 채우기 실패(${r.table} ${r.id}): ${error.message}`);
    n += 1;
  }
  return n;
}

/**
 * 품목을 뺄 때(item-manage.ts removeCustomItem) 그 품목으로 다시 맞춘 줄을 되돌린다. 되돌린 줄 수.
 * 기록표의 "화학 전반 맞추기" 줄을 읽어, 지금 item_nos 에 그 번호가 있는 줄만 번호를 빼고, 비면 원래 matched_terms 로(rematch-record.ts).
 */
export async function undoBroadRematch(db: SupabaseClient, itemNo: number): Promise<number> {
  const log = await db
    .from(SETTING_LOG_TABLE)
    .select("id, before_value")
    .eq("item_no", itemNo)
    .eq("action", REMATCH_ACTION)
    .order("id", { ascending: true });
  if (log.error) throw new Error(`화학 전반 맞추기 기록 읽기 실패: ${log.error.message}`);
  const records = mergeRematchRecords((log.data ?? []).map((r) => decodeRematchRecord(r.before_value as string | null)));
  let n = 0;
  for (const table of REMATCH_TABLES) {
    const mine = records.filter((r) => r.table === table);
    if (mine.length === 0) continue;
    const cur = await db.from(table).select("id, item_nos, matched_terms").in("id", mine.map((r) => r.id));
    if (cur.error) throw new Error(`되돌릴 줄 읽기 실패(${table}): ${cur.error.message}`);
    const byId = new Map((cur.data ?? []).map((r) => [Number(r.id), { itemNos: ((r.item_nos ?? []) as unknown[]).map(Number), matchedTerms: termsOf(r.matched_terms) }]));
    for (const rec of mine) {
      const next = undoRematchUpdate(itemNo, rec, byId.get(rec.id) ?? null);
      if (!next) continue;
      const { error } = await db.from(table).update(next).eq("id", rec.id);
      if (error) throw new Error(`되돌리기 실패(${table} ${rec.id}): ${error.message}`);
      n += 1;
    }
  }
  return n;
}
