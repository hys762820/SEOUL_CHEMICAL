"use server";

// 접수 이력 수정과 파일 이관의 서버 액션. 모두 로그인과 허용 목록을 먼저 확인한다.

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { changeProgress, deleteReceipts, importReceipts, noteChangeAuthor, updateReceipt, type ImportCounts } from "./history-db";
import { decodeCsv, parseReceiptCsv, parseReceiptTable, type ParsedFile } from "./import-file";
import { readReceiptXlsx } from "./import-xlsx";
import { isProgressChange, type ProgressChange } from "./progress";
import { validateReceipt, type FieldErrors, type ReceiptInput } from "./receipt";

/** ordered: 발주일을 새로 넣어 '발주 확정'으로 자동 체크했는지, unordered: 발주일을 지워 체크를 풀었는지 */
export type ReceiptEditResult = { ok: true; ordered: boolean; unordered: boolean } | { ok: false; message: string; errors: FieldErrors };

/** 접수 상세에서 고친 칸과 품목을 저장한다. 진행 상태는 따로 저장한다(changeProgressAction). */
export async function saveReceiptEditsAction(id: number, input: ReceiptInput): Promise<ReceiptEditResult> {
  const user = await requireAllowedUser();

  if (!Number.isSafeInteger(id) || id <= 0) return { ok: false, message: "바꿀 수 없는 요청입니다.", errors: {} };
  let checked: ReturnType<typeof validateReceipt>;
  try {
    // 이관한 접수는 상세주소가 비어 있을 수 있어, 고칠 때는 상세주소를 요구하지 않는다.
    checked = validateReceipt({ ...input, addressDetail: input.addressDetail.trim() || "-" }, false, false);
  } catch {
    return { ok: false, message: "입력값을 읽지 못했습니다.", errors: {} };
  }
  if (!checked.ok) return { ok: false, message: "표시한 칸을 확인하세요.", errors: checked.errors };
  checked.row.receipt.address_detail = input.addressDetail.trim() || null;

  let saved: Awaited<ReturnType<typeof updateReceipt>>;
  try {
    saved = await updateReceipt(id, checked.row);
    if (!saved) return { ok: false, message: "접수를 찾지 못했습니다.", errors: {} };
  } catch {
    return { ok: false, message: "저장하지 못했습니다. 잠시 뒤 다시 해 보세요.", errors: {} };
  }
  // 발주 확정 건이면 DB가 배차 알림을 남겼다. 고친 사람을 적는다.
  await noteChangeAuthor([id], user.email);
  refresh();
  return { ok: true, ordered: saved.autoOrdered, unordered: saved.autoUnordered };
}

/** 견적서 발송·발주 확정 여부를 반영하고 화면을 새로 그린다. */
export async function changeProgressAction(
  id: number,
  change: ProgressChange,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const user = await requireAllowedUser();

  if (!Number.isSafeInteger(id) || id <= 0 || !isProgressChange(change)) {
    return { ok: false, message: "바꿀 수 없는 요청입니다." };
  }
  let changed: boolean;
  try {
    changed = await changeProgress(id, change);
  } catch {
    return { ok: false, message: "진행 상태를 저장하지 못했습니다." };
  }
  await noteChangeAuthor([id], user.email);
  refresh();
  return changed ? { ok: true } : { ok: false, message: "접수를 찾지 못했습니다. 목록을 새로 고쳐 보세요." };
}

/** 견적서를 내보낸 뒤, 그 견적서에 담긴 접수를 한꺼번에 '견적서 발송'으로 기록한다. 이미 발송한 접수는 그대로 둔다. */
export async function markQuotedAction(ids: number[]): Promise<{ ok: true } | { ok: false; message: string }> {
  await requireAllowedUser();

  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50 || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
    return { ok: false, message: "바꿀 수 없는 요청입니다." };
  }
  try {
    for (const id of new Set(ids)) await changeProgress(id, "sent");
  } catch {
    refresh();
    return { ok: false, message: "일부 접수를 기록하지 못했습니다. 진행 상태를 확인하세요." };
  }
  refresh();
  return { ok: true };
}

/**
 * 이력관리에서 고른 접수의 진행 상태를 한꺼번에 바꾼다(체크 또는 체크 풀기). 한 번에 100건까지.
 * 발주 확정은 견적서 발송도 함께 체크한다(PROGRESS_CHANGES). 이미 그 상태인 접수는 값이 그대로다.
 * '선택' 뒤의 버튼과, 진행 상태 체크 칸을 끌어서 여러 줄을 한꺼번에 체크할 때 쓴다.
 */
export async function bulkProgressAction(
  ids: number[],
  change: ProgressChange,
): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
  const user = await requireAllowedUser();

  if (
    !isProgressChange(change) ||
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 100 ||
    !ids.every((id) => Number.isSafeInteger(id) && id > 0)
  ) {
    return { ok: false, message: "기록할 접수를 다시 골라 주세요(한 번에 100건까지)." };
  }
  let count = 0;
  try {
    for (const id of new Set(ids)) if (await changeProgress(id, change)) count += 1;
  } catch {
    await noteChangeAuthor([...new Set(ids)], user.email);
    refresh();
    return { ok: false, message: `${count}건까지 기록하고 멈췄습니다. 진행 상태를 확인하세요.` };
  }
  await noteChangeAuthor([...new Set(ids)], user.email);
  refresh();
  return { ok: true, count };
}

/** 이력관리에서 고른 접수를 지운다. 한 번에 100건까지. 되돌릴 수 없다. */
export async function deleteReceiptsAction(ids: number[]): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
  const user = await requireAllowedUser();

  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || !ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
    return { ok: false, message: "지울 접수를 다시 골라 주세요(한 번에 100건까지)." };
  }
  try {
    const count = await deleteReceipts([...new Set(ids)]);
    await noteChangeAuthor([...new Set(ids)], user.email);
    refresh();
    return { ok: true, count };
  } catch {
    return { ok: false, message: "접수를 지우지 못했습니다. 잠시 뒤 다시 해 보세요." };
  }
}

export type ImportState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "preview" | "done";
      total: number;
      skipped: ParsedFile["skipped"];
      incompleteRows: number[];
      duplicateRows: number[];
      counts: ImportCounts;
    };

/** 같은 파일로 '미리보기'(아무것도 바꾸지 않음)와 '가져오기'를 한다. 화면에는 건수와 줄 번호만 돌려준다. */
export async function importAction(_previous: ImportState, formData: FormData): Promise<ImportState> {
  await requireAllowedUser();

  const run = formData.get("mode") === "run";
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "엑셀(.xlsx)이나 CSV 파일을 고르세요." };
  const name = file.name.toLowerCase();
  const excel = name.endsWith(".xlsx");
  if (!excel && !name.endsWith(".csv")) {
    return { status: "error", message: "엑셀(.xlsx)이나 CSV 파일만 받습니다. .xls 파일은 엑셀에서 .xlsx 로 다시 저장해 주세요." };
  }
  if (file.size > 900_000) return { status: "error", message: "파일이 너무 큽니다(900KB까지)." };
  if (run && formData.get("confirmed") !== "on") {
    return { status: "error", message: "실제 거래처 정보를 저장해도 되는지 확인란에 표시하세요." };
  }

  let parsed: ParsedFile;
  try {
    const priceIsTemp = formData.get("price_is_temp") === "on";
    parsed = excel
      ? parseReceiptTable(await readReceiptXlsx(await file.arrayBuffer()), priceIsTemp)
      : parseReceiptCsv(decodeCsv(new Uint8Array(await file.arrayBuffer())), priceIsTemp);
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "파일을 읽지 못했습니다." };
  }
  if (parsed.rows.length === 0) return { status: "error", message: "가져올 접수가 없습니다." };

  try {
    const counts = await importReceipts(parsed.rows, !run);
    return {
      status: run ? "done" : "preview",
      total: parsed.rows.length + parsed.skipped.length,
      skipped: parsed.skipped,
      incompleteRows: parsed.incompleteRows,
      duplicateRows: parsed.duplicateRows,
      counts,
    };
  } catch {
    return { status: "error", message: "DB 처리에 실패해 아무것도 바꾸지 않았습니다. quote_ 표 파일이 반영됐는지 확인하세요." };
  }
}
