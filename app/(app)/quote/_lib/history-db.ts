// 접수 이력 조회·수정·이관. 서버 전용이며 호출하는 쪽에서 먼저 로그인과 허용 목록을 확인한다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ReceiptRecord } from "./history";
import type { ImportRow } from "./import-file";

async function call<T>(name: string, payload: unknown): Promise<T> {
  const { data, error } = await createSupabaseAdminClient().rpc(name, { payload });
  if (error) {
    console.error(`[quote] ${name} 실패:`, error.message);
    throw new Error(`${name} 실패`);
  }
  return data as T;
}

export function searchReceipts(
  conditions: Record<string, string | number | boolean | null>,
): Promise<{ total: number; rows: ReceiptRecord[] }> {
  return call("quote_search_receipts", conditions);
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
