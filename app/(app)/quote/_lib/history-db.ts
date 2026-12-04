// 접수 이력 조회·수정·이관. 서버 전용이며 호출하는 쪽에서 먼저 로그인과 허용 목록을 확인한다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { priceNoteOf, recoverPrice, type ReceiptRecord } from "./history";
import { EMPTY_DELIVERY, ORDER_FILE_TYPES, type DeliveryAlert, type DeliveryInfo, type OrderFile } from "./order-files";
import type { ImportRow } from "./import-file";
import type { ReceiptRow } from "./receipt";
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

export async function searchReceipts(
  conditions: Record<string, string | number | boolean | null>,
): Promise<{ total: number; rows: ReceiptRecord[] }> {
  const found = await call<{ total: number; rows: ReceiptRecord[] }>("quote_search_receipts", conditions);
  // 예전 불러오기로 비고에만 남은 단가를 단가로 보여 준다(recoverPrice).
  return { ...found, rows: found.rows.map(recoverPrice) };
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
  values: Record<string, string | number | boolean | null>,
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

/**
 * 접수 한 건의 칸과 품목을 고친다(접수 상세). 진행 상태와 거래처 마스터는 건드리지 않는다.
 * 품목은 줄 번호로 덮어쓰고 남는 줄을 지운다. 임의단가 표시는 품목과 단가를 바꾸지 않은 줄에만 남긴다.
 * 없는 접수면 false. 발주일을 새로 넣어 '발주 확정'으로 체크했으면 autoOrdered, 발주일을 지워 체크를 풀었으면 autoUnordered 가 true
 */
export async function updateReceipt(id: number, row: ReceiptRow): Promise<false | { autoOrdered: boolean; autoUnordered: boolean }> {
  const db = createSupabaseAdminClient();
  const { data: before, error: readError } = await db
    .from("quote_receipt_items")
    .select("line_no, product_name, unit_price, price_is_temp")
    .eq("receipt_id", id);
  if (readError) {
    console.error("[quote] 품목 읽기 실패:", readError.message);
    throw new Error("품목을 읽지 못했습니다.");
  }

  // 단가가 비고에만 남아 있던 접수(recoverPrice): 그 단가 그대로 저장하면 임의단가 표시를 이어 간다.
  const { data: receipt } = await db.from("quote_receipts").select("memo, order_date").eq("id", id).maybeSingle();
  const note = priceNoteOf((receipt?.memo as string | null) ?? null);

  const { is_quoted: _quoted, is_ordered: _ordered, ...fields } = row.receipt;
  void _quoted;
  void _ordered;
  // 발주일을 새로 넣거나 바꾸면 '발주 확정'으로 체크한다(담당자가 체크를 잊어도). 같은 날짜를 다시 저장하면 체크를 건드리지 않는다
  // (발주 확정을 일부러 풀었으면 그대로 둔다). 발주일을 지우면 '발주 확정' 체크도 푼다(견적서 발송은 그대로).
  const orderDate = fields.order_date;
  const oldOrderDate = (receipt?.order_date as string | null | undefined) ?? null;
  const autoOrder = typeof orderDate === "string" && orderDate !== oldOrderDate;
  const autoUnorder = orderDate === null && oldOrderDate !== null;
  const progress = autoOrder ? PROGRESS_CHANGES.ordered.set : autoUnorder ? PROGRESS_CHANGES.unordered.set : {};
  if (!(await patchReceipt(id, { ...fields, ...progress }))) return false;

  const items = row.items.map((item, index) => {
    const old = before.find((line) => line.line_no === index + 1);
    const recovered = Boolean(note?.temp && old && old.unit_price === null && row.items.length === 1 && item.unit_price === note.price && old.product_name === item.product_name);
    const keepTemp = recovered || Boolean(old?.price_is_temp && old.unit_price === item.unit_price && old.product_name === item.product_name);
    return { receipt_id: id, line_no: index + 1, ...item, price_is_temp: keepTemp };
  });
  const { error: itemError } = await db.from("quote_receipt_items").upsert(items, { onConflict: "receipt_id,line_no" });
  if (itemError) {
    console.error("[quote] 품목 저장 실패:", itemError.message);
    throw new Error("품목을 저장하지 못했습니다.");
  }
  const { error: trimError } = await db.from("quote_receipt_items").delete().eq("receipt_id", id).gt("line_no", items.length);
  if (trimError) {
    console.error("[quote] 남는 품목 삭제 실패:", trimError.message);
    throw new Error("지운 품목을 정리하지 못했습니다.");
  }
  return { autoOrdered: autoOrder, autoUnordered: autoUnorder };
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
  const db = createSupabaseAdminClient();
  // 접수를 지우면 발주서 파일 목록은 함께 지워진다(on delete cascade). 보관함의 파일도 지운다.
  const { data: files } = await db.from("quote_order_files").select("storage_path").in("receipt_id", ids);
  const { data, error } = await db.from("quote_receipts").delete().in("id", ids).select("id");
  if (error) {
    console.error("[quote] 접수 삭제 실패:", error.message);
    throw new Error("접수를 지우지 못했습니다.");
  }
  const paths = (files ?? []).map((f) => f.storage_path as string);
  if (paths.length > 0) {
    const { error: removeError } = await db.storage.from(ORDER_BUCKET).remove(paths);
    if (removeError) console.error("[quote] 발주서 파일 정리 실패:", removeError.message);
  }
  return data.length;
}

// ---------- 발주서 파일 ----------

const ORDER_BUCKET = "quote-order-files";

/** 접수 한 건의 발주서 파일(올린 순서) */
export async function listOrderFiles(receiptId: number): Promise<OrderFile[]> {
  const { data, error } = await createSupabaseAdminClient()
    .from("quote_order_files")
    .select("id, file_name, content_type, size_bytes, uploaded_by, created_at")
    .eq("receipt_id", receiptId)
    .order("created_at");
  if (error) {
    console.error("[quote] 발주서 파일 목록 실패:", error.message);
    throw new Error("발주서 파일 목록을 읽지 못했습니다.");
  }
  return data as OrderFile[];
}

/** 접수가 있는지 */
export async function receiptExists(receiptId: number): Promise<boolean> {
  const { data } = await createSupabaseAdminClient().from("quote_receipts").select("id").eq("id", receiptId).maybeSingle();
  return Boolean(data);
}

/** 브라우저가 파일을 바로 올릴 자리(2시간 유효)를 만든다. 서버로 파일 내용을 보내지 않아 크기 제한에 걸리지 않는다. */
export async function startOrderUpload(receiptId: number, contentType: string): Promise<{ path: string; token: string }> {
  const path = `receipt/${receiptId}/${crypto.randomUUID()}.${ORDER_FILE_TYPES[contentType]}`;
  const { data, error } = await createSupabaseAdminClient().storage.from(ORDER_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[quote] 발주서 올릴 자리 만들기 실패:", error?.message);
    throw new Error("파일을 올릴 준비를 하지 못했습니다.");
  }
  return { path, token: data.token };
}

/** 다 올린 파일을 목록에 남긴다. 보관함에 실제로 있는지와 크기를 확인한다. */
export async function addOrderFile(receiptId: number, path: string, fileName: string, uploadedBy: string): Promise<void> {
  const db = createSupabaseAdminClient();
  const folder = `receipt/${receiptId}`;
  const name = path.slice(folder.length + 1);
  const { data: found, error: findError } = await db.storage.from(ORDER_BUCKET).list(folder, { search: name });
  const object = found?.find((o) => o.name === name);
  if (findError || !object) throw new Error("올린 파일을 찾지 못했습니다. 다시 올려 주세요.");
  const meta = (object.metadata ?? {}) as { size?: number; mimetype?: string };
  const { error } = await db.from("quote_order_files").insert({
    receipt_id: receiptId,
    storage_path: path,
    file_name: fileName.slice(0, 200),
    content_type: meta.mimetype ?? null,
    size_bytes: typeof meta.size === "number" ? meta.size : null,
    uploaded_by: uploadedBy,
  });
  if (error) {
    console.error("[quote] 발주서 파일 기록 실패:", error.message);
    await db.storage.from(ORDER_BUCKET).remove([path]);
    throw new Error("파일을 목록에 남기지 못했습니다.");
  }
}

/** 파일을 여는 주소(1분 유효). 받을 때 원래 이름으로 저장된다. */
export async function orderFileLink(fileId: number, download: boolean): Promise<string | null> {
  const db = createSupabaseAdminClient();
  const { data: file } = await db.from("quote_order_files").select("storage_path, file_name").eq("id", fileId).maybeSingle();
  if (!file) return null;
  const { data, error } = await db.storage
    .from(ORDER_BUCKET)
    .createSignedUrl(file.storage_path as string, 60, download ? { download: file.file_name as string } : undefined);
  if (error || !data) {
    console.error("[quote] 발주서 파일 주소 실패:", error?.message);
    throw new Error("파일 주소를 만들지 못했습니다.");
  }
  return data.signedUrl;
}

/** 발주서 파일을 지운다(목록과 보관함 모두). */
export async function removeOrderFile(fileId: number): Promise<boolean> {
  const db = createSupabaseAdminClient();
  const { data: file } = await db.from("quote_order_files").select("storage_path").eq("id", fileId).maybeSingle();
  if (!file) return false;
  const { error } = await db.from("quote_order_files").delete().eq("id", fileId);
  if (error) {
    console.error("[quote] 발주서 파일 삭제 실패:", error.message);
    throw new Error("파일을 지우지 못했습니다.");
  }
  const { error: removeError } = await db.storage.from(ORDER_BUCKET).remove([file.storage_path as string]);
  if (removeError) console.error("[quote] 보관함 파일 삭제 실패:", removeError.message);
  return true;
}

// ---------- 배차 연동 ----------

/** 배차 탭에서 정한 납품요청일·배송 희망 시간·배송지 담당자. 없으면 빈 값 */
export async function loadDeliveryInfo(quoteNo: string): Promise<DeliveryInfo> {
  const db = createSupabaseAdminClient();
  const [date, window, contact] = await Promise.all([
    db.from("quote_delivery_dates").select("delivery_date").eq("quote_no", quoteNo).maybeSingle(),
    db.from("quote_delivery_windows").select("from_min, to_min").eq("quote_no", quoteNo).maybeSingle(),
    db.from("quote_delivery_contacts").select("contact_name").eq("quote_no", quoteNo).maybeSingle(),
  ]);
  for (const result of [date, window, contact]) if (result.error) console.error("[quote] 배차 값 읽기 실패:", result.error.message);
  return {
    ...EMPTY_DELIVERY,
    deliveryDate: (date.data?.delivery_date as string | undefined) ?? null,
    timeFromMin: (window.data?.from_min as number | null | undefined) ?? null,
    timeToMin: (window.data?.to_min as number | null | undefined) ?? null,
    siteContact: (contact.data?.contact_name as string | null | undefined) ?? null,
  };
}

/**
 * 배차 변경 알림에 고친 사람을 적는다. 알림은 DB 트리거가 남기고(quote_delivery_changes), 여기서는 확인 전 알림에 이메일만 채운다.
 * 못 적어도 저장은 끝났으므로 오류를 내지 않는다.
 */
export async function noteChangeAuthor(receiptIds: number[], email: string): Promise<void> {
  if (receiptIds.length === 0) return;
  const { error } = await createSupabaseAdminClient()
    .from("quote_delivery_changes")
    .update({ changed_by: email })
    .in("receipt_id", receiptIds)
    .is("acknowledged_at", null);
  if (error) console.error("[quote] 배차 알림 작성자 기록 실패:", error.message);
}

/** 이 접수로 배차에 간 알림 중 가장 최근 것. 없으면 null */
export async function loadDeliveryAlert(receiptId: number): Promise<DeliveryAlert | null> {
  const { data, error } = await createSupabaseAdminClient()
    .from("quote_delivery_changes")
    .select("kind, updated_at, acknowledged_at, acknowledged_by")
    .eq("receipt_id", receiptId)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) console.error("[quote] 배차 알림 읽기 실패:", error.message);
  return (data as DeliveryAlert | null) ?? null;
}
