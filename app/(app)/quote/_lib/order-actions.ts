"use server";

// 접수 상세의 발주서 파일 서버 액션. 모두 로그인과 허용 목록을 먼저 확인한다.
// 파일 내용은 서버를 거치지 않고 브라우저가 보관함(비공개 Storage)에 바로 올린다. 서버는 올릴 자리와 여는 주소만 만든다.

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { addOrderFile, orderFileLink, receiptExists, removeOrderFile, startOrderUpload } from "./history-db";
import { ORDER_FILE_MAX, orderFileType } from "./order-files";

type Fail = { ok: false; message: string };

const validId = (id: number) => Number.isSafeInteger(id) && id > 0;

/** 파일을 올릴 자리를 만든다. 형식(PDF·JPG·PNG)과 크기(10MB)를 먼저 본다. */
export async function startOrderUploadAction(
  receiptId: number,
  fileName: string,
  type: string,
  size: number,
): Promise<{ ok: true; path: string; token: string; contentType: string } | Fail> {
  await requireAllowedUser();
  if (!validId(receiptId) || typeof fileName !== "string" || !fileName.trim()) return { ok: false, message: "올릴 파일을 다시 골라 주세요." };
  const contentType = orderFileType(fileName, String(type ?? ""));
  if (!contentType) return { ok: false, message: "PDF, JPG, PNG 파일만 올릴 수 있습니다." };
  if (!(Number.isFinite(size) && size > 0 && size <= ORDER_FILE_MAX)) return { ok: false, message: "10MB 이하 파일만 올릴 수 있습니다." };
  try {
    if (!(await receiptExists(receiptId))) return { ok: false, message: "접수를 찾지 못했습니다." };
    return { ok: true, ...(await startOrderUpload(receiptId, contentType)), contentType };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "파일을 올릴 준비를 하지 못했습니다." };
  }
}

/** 다 올린 파일을 목록에 남긴다. */
export async function finishOrderUploadAction(receiptId: number, path: string, fileName: string): Promise<{ ok: true } | Fail> {
  const user = await requireAllowedUser();
  const pattern = new RegExp(`^receipt/${receiptId}/[0-9a-f-]{36}\\.(pdf|jpg|png)$`);
  if (!validId(receiptId) || typeof path !== "string" || !pattern.test(path)) return { ok: false, message: "올린 파일을 확인하지 못했습니다." };
  try {
    await addOrderFile(receiptId, path, String(fileName || "발주서"), user.email);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "파일을 목록에 남기지 못했습니다." };
  }
  refresh();
  return { ok: true };
}

/** 파일을 여는(또는 내려받는) 주소. 1분 동안만 열린다. */
export async function orderFileUrlAction(fileId: number, download = false): Promise<{ ok: true; url: string } | Fail> {
  await requireAllowedUser();
  if (!validId(fileId)) return { ok: false, message: "파일을 찾지 못했습니다." };
  try {
    const url = await orderFileLink(fileId, download === true);
    return url ? { ok: true, url } : { ok: false, message: "파일을 찾지 못했습니다." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "파일 주소를 만들지 못했습니다." };
  }
}

/** 발주서 파일을 지운다. 되돌릴 수 없다. */
export async function deleteOrderFileAction(fileId: number): Promise<{ ok: true } | Fail> {
  await requireAllowedUser();
  if (!validId(fileId)) return { ok: false, message: "파일을 찾지 못했습니다." };
  try {
    if (!(await removeOrderFile(fileId))) return { ok: false, message: "이미 지운 파일입니다." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "파일을 지우지 못했습니다." };
  }
  refresh();
  return { ok: true };
}
