// 접수 이력 조회·수정·이관. 서버 전용이며 호출하는 쪽에서 먼저 로그인과 허용 목록을 확인한다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ReceiptRecord } from "./history";
import type { ImportRow } from "./import-file";

async function call<T>(name: string, payload: unknown): Promise<T> {
  const { data, error } = await createSupabaseAdminClient().rpc(name, { payload });
  if (error) {
    console.error(`[quote] ${name} 실패:`, error.message);
    throw new Error(
      /api key|jwt/i.test(error.message)
        ? "DB 접속 키가 거절됐습니다. .env.local의 Supabase 키를 확인하세요."
        : "DB에 quote_ 표 파일이 반영됐는지 확인하세요.",
    );
  }
  return data as T;
}

export function searchReceipts(
  conditions: Record<string, string | number | boolean | null>,
): Promise<{ total: number; rows: ReceiptRecord[] }> {
  return call("quote_search_receipts", conditions);
}

/** 주소에 담긴 "3,5,8" 같은 접수 번호 목록. 최대 20건 */
export function readIds(value: string): number[] {
  const ids = value.split(",").map(Number).filter((id) => Number.isSafeInteger(id) && id > 0);
  return [...new Set(ids)].slice(0, 20);
}

/** 접수일 순으로 정렬한 접수들. 없는 번호는 빠진다. */
export async function loadReceipts(ids: number[]): Promise<ReceiptRecord[]> {
  const found = await Promise.all(ids.map(async (id) => (await searchReceipts({ id })).rows[0]));
  return found
    .filter((record): record is ReceiptRecord => Boolean(record))
    .sort((a, b) => a.receipt_date.localeCompare(b.receipt_date) || a.id - b.id);
}

export function updateReceipt(changes: {
  id: number;
  is_quoted: boolean;
  is_ordered: boolean;
  payment_terms: string | null;
  special_note: string | null;
  memo: string | null;
}): Promise<boolean> {
  return call("quote_update_receipt", changes);
}

export type ImportCounts = {
  new: number;
  updated: number;
  kept: number;
  new_customers: number;
  conflict_rows: number[];
};

export function importReceipts(rows: ImportRow[], dryRun: boolean): Promise<ImportCounts> {
  return call("quote_import_receipts", { rows, dry_run: dryRun });
}
