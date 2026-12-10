// 화학 전반 줄 다시 맞추기(2026-12-08, 58단계): 화면에서 품목을 더하면, 관련 품목 없이 남겨 둔 "화학 전반" 줄을
// 새 품목 이름·HS 로 다시 맞춰 관련 품목을 채운다. 외부 요청 없음(DB 만). 서버에서만 쓴다.
// - 해외 문서(regulation_overseas_docs, 켜진 줄, item_nos 빈 값): 사이트 언어의 품목 이름(itemOverseasTerms)으로 제목을 본다.
//   인도 관보는 이름 + HS(egazetteItemHits), 베트남 전자관보는 베트남어·영어 이름 + HS(congbaoItemHits, 63단계), KOTRA 는 한글 이름(kotraNameHit).
// - 미국 무역위원회 조사(regulation_overseas_cases, 켜진 줄, item_nos 빈 값): 미국 제목 이름(itcTerms).
// - 전자관보 화학 원료 공고(regulation_gazette_notices, item_nos 빈 값, matched_terms 에 "화학 전반"): 한글 이름.
//   걸리면 표의 관련 품목만 채운다(변경 내역 줄은 이미 지난 일이라 그대로 둔다).
// 이미 지난 줄이라 변경 내역·메일·카드 "새 문서"에는 새로 넣지 않는다(화면 목록의 관련 품목만 바뀐다).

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

export type RematchRow = { table: string; id: number; title: string; terms: string[] };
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
  const docs = await db.from(OVERSEAS_TABLE).select("id, source, title").eq("is_active", true).eq("item_nos", "{}").limit(5000);
  if (docs.error) throw new Error(`해외 문서 읽기 실패: ${docs.error.message}`);
  for (const r of docs.data ?? []) {
    const terms = rematchTerms(String(r.source), String(r.title ?? ""), item);
    if (terms.length) out.docs.push({ table: OVERSEAS_TABLE, id: Number(r.id), title: String(r.title), terms });
  }
  const itc = itcTerms([item])[0]?.terms ?? [];
  if (itc.length) {
    const cases = await db.from("regulation_overseas_cases").select("id, title").eq("is_active", true).eq("item_nos", "{}").limit(5000);
    if (!cases.error) {
      for (const r of cases.data ?? []) {
        const terms = itc.filter((t) => itcTitleHas(String(r.title ?? ""), t));
        if (terms.length) out.cases.push({ table: "regulation_overseas_cases", id: Number(r.id), title: String(r.title), terms });
      }
    }
  }
  const names = kotraItemNames([item]);
  const gz = await db.from(GAZETTE_TABLE).select("id, title, matched_terms").eq("item_nos", "{}").limit(5000);
  if (!gz.error) {
    for (const r of gz.data ?? []) {
      if (!((r.matched_terms ?? []) as string[]).includes(BROAD_LABEL)) continue;
      const terms = names.filter((n) => kotraNameHit(String(r.title ?? ""), n.name)).map((n) => n.name);
      if (terms.length) out.gazette.push({ table: GAZETTE_TABLE, id: Number(r.id), title: String(r.title), terms });
    }
  }
  return out;
}

/** 찾은 줄의 관련 품목을 채운다(item_nos = [새 품목], 걸린 말 더함). 고친 줄 수 */
export async function applyBroadRematch(db: SupabaseClient, item: ListItem, plan: RematchPlan): Promise<number> {
  let n = 0;
  for (const r of [...plan.docs, ...plan.cases, ...plan.gazette]) {
    const { error } = await db.from(r.table).update({ item_nos: [item.no], matched_terms: r.terms }).eq("id", r.id);
    if (error) throw new Error(`관련 품목 채우기 실패(${r.table} ${r.id}): ${error.message}`);
    n += 1;
  }
  return n;
}
