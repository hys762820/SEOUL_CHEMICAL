// 접수 이력 조회·수정·이관. 서버 전용이며 호출하는 쪽에서 먼저 로그인과 허용 목록을 확인한다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ReceiptRecord } from "./history";
import type { ImportRow } from "./import-file";
import { PROGRESS_CHANGES, type ProgressChange } from "./progress";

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

/** 이력 전체(접수일 최신순). 검색 조건은 filterReceipts 로 거른다. 접수가 2만 건을 넘기면 DB에서 거르게 바꾼다. */
export async function loadAllReceipts(): Promise<ReceiptRecord[]> {
  return (await searchReceipts({ limit: 20000 })).rows;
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

/** 접수 한 건의 일부 칸만 고치고 고친 시각을 남긴다. 조건에 맞는 접수가 없으면 false */
async function patchReceipt(
  id: number,
  values: Record<string, string | boolean | null>,
  require?: { column: string; value: boolean },
): Promise<boolean> {
  const now = new Date().toISOString();
  let query = createSupabaseAdminClient()
    .from("quote_receipts")
    .update({ ...values, edited_at: now, updated_at: now })
    .eq("id", id);
  if (require) query = query.eq(require.column, require.value);

  const { data, error } = await query.select("id");
  if (error) {
    console.error("[quote] 접수 수정 실패:", error.message);
    throw new Error("접수를 수정하지 못했습니다.");
  }
  return data.length > 0;
}

/** 진행 상태는 건드리지 않는다. */
export function updateReceiptNotes(
  id: number,
  notes: { payment_terms: string | null; special_note: string | null; memo: string | null },
): Promise<boolean> {
  return patchReceipt(id, notes);
}

/** 진행 상태를 바꾼다. 없는 접수면 false */
export function changeProgress(id: number, change: ProgressChange): Promise<boolean> {
  return patchReceipt(id, PROGRESS_CHANGES[change].set);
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

/** 접수를 지운다. 품목은 표에서 함께 지워지고(on delete cascade), 거래처와 견적번호 순번은 그대로 둔다. 지운 건수를 돌려준다. */
export async function deleteReceipts(ids: number[]): Promise<number> {
  const { data, error } = await createSupabaseAdminClient().from("quote_receipts").delete().in("id", ids).select("id");
  if (error) {
    console.error("[quote] 접수 삭제 실패:", error.message);
    throw new Error("접수를 지우지 못했습니다.");
  }
  return data.length;
}
