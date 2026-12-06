// 계정별로 마지막에 올린 접수내역 엑셀 (표 quote_delivery_excel). 서버에서만 부른다 (secret 키).
// [엑셀 지우기] 또는 30일 동안 안 쓰면 지운다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ParsedSheet } from "./excel";

export type ExcelView = "excel" | "merged";
export type MyExcel = { name: string; sheet: ParsedSheet; view: ExcelView; savedAt: number };

const TABLE = "quote_delivery_excel";
export const EXCEL_KEEP_DAYS = 30;

function check(res: { error: { message: string } | null }, what: string) {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
}

/** 내 엑셀 읽기. 읽을 때 30일 넘게 안 쓴 엑셀(누구 것이든)은 지우고, 내 것은 쓴 시각을 새로 적는다 */
export async function readMyExcel(email: string): Promise<MyExcel | null> {
  const db = createSupabaseAdminClient();
  const cutoff = new Date(Date.now() - EXCEL_KEEP_DAYS * 86_400_000).toISOString();
  check(await db.from(TABLE).delete().lt("used_at", cutoff), "오래된 엑셀 지우기");
  const res = await db.from(TABLE).select("file_name, sheet, view, saved_at").eq("user_email", email).maybeSingle();
  check(res, "엑셀 읽기");
  const r = res.data as { file_name: string; sheet: ParsedSheet; view: ExcelView; saved_at: string } | null;
  if (!r) return null;
  check(await db.from(TABLE).update({ used_at: new Date().toISOString() }).eq("user_email", email), "엑셀 쓴 시각 적기");
  return { name: r.file_name, sheet: r.sheet, view: r.view, savedAt: Date.parse(r.saved_at) };
}

/** 내 엑셀이 언제 올라갔는지만 (다른 컴퓨터에서 바꿨는지 볼 때). 없으면 null */
export async function myExcelStamp(email: string): Promise<number | null> {
  const db = createSupabaseAdminClient();
  const res = await db.from(TABLE).select("saved_at").eq("user_email", email).maybeSingle();
  check(res, "엑셀 확인");
  const r = res.data as { saved_at: string } | null;
  return r ? Date.parse(r.saved_at) : null;
}

/** 새 엑셀 저장 (예전 것은 바뀜). 올린 시각을 돌려준다 */
export async function saveMyExcel(email: string, name: string, sheet: ParsedSheet, view: ExcelView): Promise<number> {
  const now = new Date();
  const db = createSupabaseAdminClient();
  check(
    await db.from(TABLE).upsert({ user_email: email, file_name: name.slice(0, 200), sheet, view, saved_at: now.toISOString(), used_at: now.toISOString() }),
    "엑셀 저장",
  );
  return now.getTime();
}

export async function setMyExcelView(email: string, view: ExcelView): Promise<void> {
  const db = createSupabaseAdminClient();
  check(await db.from(TABLE).update({ view, used_at: new Date().toISOString() }).eq("user_email", email), "보기 저장");
}

export async function deleteMyExcel(email: string): Promise<void> {
  const db = createSupabaseAdminClient();
  check(await db.from(TABLE).delete().eq("user_email", email), "엑셀 지우기");
}
