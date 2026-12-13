// 추가 품목을 더하고 뺄 때 DB 에 쓰는 순서(2026-12-13). 중간에 실패해도 일부만 저장된 채 남지 않고, 다시 눌러도 안전하게 한다.
// - 더하기: 품목을 꺼진 채로 저장 → 지금 기준 저장 → 마지막에 품목을 켠다. 중간에 실패하면 새로 넣은 줄을 정리한다.
//   정리까지 실패해도 품목은 꺼진 채(목록에 안 보임)라, 다시 더하면 같은 CAS 로 되살린다(custom-items.ts previewNewItem).
// - 빼기: 지금 기준을 먼저 끄고 품목은 마지막에 끈다. 중간에 실패하면 끈 기준을 다시 켠다. 품목이 켜진 채라 다시 뺄 수 있다.
// 화면에는 한국어 한 문장만, DB 오류 원문은 서버 로그에만 남긴다.

import type { SupabaseClient } from "@supabase/supabase-js";

const ITEMS = "regulation_custom_items";
const CUSTOMS = "regulation_customs_requirements";
const FACTS = "regulation_chem_facts";

type DbError = { code?: string; message: string };
type Row = Record<string, unknown>;

const log = (what: string, error: DbError | null) => console.error(`[규제] 품목 관리(${what}):`, error?.message ?? "바뀐 줄이 없습니다");

/** 해외 검색 이름 칸이 아직 없을 때(표 파일 반영 전)의 오류: 이름 없이 다시 저장한다 */
function isMissingColumn(error: DbError): boolean {
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|Could not find the .* column/i.test(error.message);
}

/** 켜진 기준 줄을 끄고, 끈 줄 번호를 돌려준다 */
async function turnOff(db: SupabaseClient, table: string, column: string, values: string[]): Promise<{ ids: number[]; error: DbError | null }> {
  if (values.length === 0) return { ids: [], error: null };
  const { data, error } = await db.from(table).update({ is_active: false }).in(column, values).eq("is_active", true).select("id");
  return { ids: (data ?? []).map((r) => Number(r.id)), error };
}

async function turnOn(db: SupabaseClient, table: string, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await db.from(table).update({ is_active: true }).in("id", ids);
  if (error) log("기준 되돌리기", error);
}

/** 다른 품목이 쓰지 않는 기준만: HS 10자리와 CAS(쓰면 null) */
export type OwnFacts = { codes: string[]; cas: string | null };

export async function storeNewItem(
  db: SupabaseClient,
  v: { row: Row; names: Row; reviveNo: number | null; user: string; customsRows: Row[]; chemRows: (itemNo: number) => Row[]; own: OwnFacts },
): Promise<{ ok: true; itemNo: number; chemRows: number } | { ok: false; error: string }> {
  const failed = { ok: false as const, error: "품목을 저장하지 못했어요. 잠시 뒤 다시 해 주세요." };
  const off = { ...v.row, is_active: false };
  const write = (cols: Row) =>
    v.reviveNo == null
      ? db.from(ITEMS).insert({ ...off, ...cols, created_by: v.user }).select("item_no").single()
      : db.from(ITEMS).update({ ...off, ...cols }).eq("item_no", v.reviveNo).eq("is_active", false).select("item_no").single();
  let saved = await write(v.names);
  if (saved.error && isMissingColumn(saved.error)) saved = await write({});
  if (saved.error || !saved.data) {
    log("품목 저장", saved.error);
    return saved.error?.code === "23505" ? { ok: false, error: "이미 있는 품목입니다. 목록을 다시 열어 확인해 주세요." } : failed;
  }
  const itemNo = Number(saved.data.item_no);

  const chemRows = v.chemRows(itemNo);
  let error: DbError | null = null;
  if (v.customsRows.length > 0) ({ error } = await db.from(CUSTOMS).upsert(v.customsRows, { onConflict: "hs_code,law_code,agency_code,document_name" }));
  if (!error && chemRows.length > 0) ({ error } = await db.from(FACTS).upsert(chemRows, { onConflict: "cas,source,category" }));
  if (!error) {
    const on = await db.from(ITEMS).update({ is_active: true }).eq("item_no", itemNo).select("item_no").single();
    if (!on.error && on.data) return { ok: true, itemNo, chemRows: chemRows.length };
    error = on.error ?? { message: "품목을 켜지 못했습니다" };
  }
  log("기준 저장", error);
  // 처음 상태로: 넣은 기준을 끄고, 새로 만든 품목 줄은 지운다(되살리던 줄은 꺼진 채 그대로)
  for (const r of [await turnOff(db, CUSTOMS, "hs_code", v.own.codes), await turnOff(db, FACTS, "cas", v.own.cas ? [v.own.cas] : [])]) if (r.error) log("기준 정리", r.error);
  if (v.reviveNo == null) {
    const del = await db.from(ITEMS).delete().eq("item_no", itemNo).eq("is_active", false);
    if (del.error) log("품목 정리", del.error);
  }
  return failed;
}

export async function storeRemoval(db: SupabaseClient, itemNo: number, own: OwnFacts): Promise<{ ok: true } | { ok: false; error: string }> {
  const customs = await turnOff(db, CUSTOMS, "hs_code", own.codes);
  const facts = customs.error ? { ids: [], error: null } : await turnOff(db, FACTS, "cas", own.cas ? [own.cas] : []);
  let error = customs.error ?? facts.error;
  if (!error) {
    const off = await db.from(ITEMS).update({ is_active: false, updated_at: new Date().toISOString() }).eq("item_no", itemNo).select("item_no").single();
    if (!off.error && off.data) return { ok: true };
    error = off.error ?? { message: "품목을 끄지 못했습니다" };
  }
  log("빼기", error);
  await turnOn(db, CUSTOMS, customs.ids);
  await turnOn(db, FACTS, facts.ids);
  return { ok: false, error: "빼지 못했어요. 바뀐 것은 없습니다. 잠시 뒤 다시 해 주세요." };
}

/** 이름 비교용: 공백을 없애고 소문자로 */
export const sameNameKey = (name: string) => name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
