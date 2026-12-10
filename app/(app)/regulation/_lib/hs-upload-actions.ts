"use server";

// HS 목록 파일 올리기 화면의 서버 동작(2026-12-09, 76-2b단계). 모두 requireAllowedUser()(로그인·허용 목록) 다음 hsUploadGate(관리자)를 확인한다.
// DB·보관함은 서버에서만 secret 키로. 규칙·저장은 hs-upload.ts.

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { HsFileError } from "./hs-file-read";
import type { HsListKind } from "./hs-file-read";
import { hsUploadGate } from "./hs-admin";
import { checkHsUpload, failHsVersion, finishHsSave, isHsPath, saveHsChunk, startHsSave, startHsUpload, type HsCheck } from "./hs-upload";
import { loadItemList } from "./item-list";

type Fail = { ok: false; message: string };

/** 로그인 + 관리자. 아니면 거절 글 */
async function gate(): Promise<{ ok: true; email: string } | Fail> {
  const user = await requireAllowedUser();
  const g = hsUploadGate(user.email);
  return g.allowed ? { ok: true, email: user.email } : { ok: false, message: g.reason ?? "HS 목록 파일을 올릴 권한이 없습니다." };
}

const plain = (e: unknown) => (e instanceof HsFileError ? e.message : "처리하지 못했습니다. 잠시 뒤 다시 해 주세요.");

/** 올릴 자리 만들기 */
export async function startHsUploadAction(fileName: string, size: number): Promise<{ ok: true; path: string; token: string } | Fail> {
  const g = await gate();
  if (!g.ok) return g;
  return startHsUpload(createSupabaseAdminClient(), String(fileName ?? ""), Number(size));
}

/** [확인]: 읽고 비교만(DB 에 쓰지 않음) */
export async function checkHsUploadAction(path: string): Promise<{ ok: true; check: HsCheck } | Fail> {
  const g = await gate();
  if (!g.ok) return g;
  if (!isHsPath(String(path))) return { ok: false, message: "잘못된 파일입니다." };
  const db = createSupabaseAdminClient();
  try {
    return { ok: true, check: await checkHsUpload(db, path, await loadItemList(db)) };
  } catch (e) {
    console.error("[규제] HS 목록 확인 실패:", e instanceof Error ? e.message : e);
    return { ok: false, message: plain(e) };
  }
}

/** [저장] 시작: 다시 확인하고 판을 만든다 */
export async function startHsSaveAction(
  path: string,
  originalName: string,
  acknowledged: boolean,
): Promise<{ ok: true; versionId: number; kind: HsListKind; total: number } | Fail> {
  const g = await gate();
  if (!g.ok) return g;
  if (!isHsPath(String(path))) return { ok: false, message: "잘못된 파일입니다." };
  const db = createSupabaseAdminClient();
  try {
    return { ok: true, ...(await startHsSave(db, path, String(originalName ?? ""), acknowledged === true, g.email, await loadItemList(db))) };
  } catch (e) {
    console.error("[규제] HS 목록 저장 시작 실패:", e instanceof Error ? e.message : e);
    return { ok: false, message: plain(e) };
  }
}

/** [저장] 한 덩어리(1,000줄). 실패하면 그 판을 failed 로 바꾸고 넣던 줄을 지운다 */
export async function saveHsChunkAction(path: string, kind: HsListKind, versionId: number, from: number): Promise<{ ok: true; next: number } | Fail> {
  const g = await gate();
  if (!g.ok) return g;
  if (!isHsPath(String(path)) || (kind !== "hs_codes" && kind !== "std_names")) return { ok: false, message: "잘못된 요청입니다." };
  const db = createSupabaseAdminClient();
  try {
    return { ok: true, next: await saveHsChunk(db, path, kind, Number(versionId), Math.max(0, Number(from) || 0)) };
  } catch (e) {
    await failHsVersion(db, kind, Number(versionId), e instanceof Error ? e.message : String(e)).catch(() => undefined);
    console.error("[규제] HS 목록 줄 넣기 실패:", e instanceof Error ? e.message : e);
    return { ok: false, message: "저장하다 멈췄습니다. 지금 목록은 그대로입니다. 다시 해 주세요." };
  }
}

/** [저장] 마치기: 줄 수 확인 → 지금 판으로 옮김 → 지난 판 정리 */
export async function finishHsSaveAction(path: string, kind: HsListKind, versionId: number): Promise<{ ok: true; rows: number } | Fail> {
  const g = await gate();
  if (!g.ok) return g;
  if (!isHsPath(String(path)) || (kind !== "hs_codes" && kind !== "std_names")) return { ok: false, message: "잘못된 요청입니다." };
  const db = createSupabaseAdminClient();
  try {
    const rows = await finishHsSave(db, path, kind, Number(versionId));
    refresh();
    return { ok: true, rows };
  } catch (e) {
    await failHsVersion(db, kind, Number(versionId), e instanceof Error ? e.message : String(e)).catch(() => undefined);
    console.error("[규제] HS 목록 저장 마치기 실패:", e instanceof Error ? e.message : e);
    return { ok: false, message: "저장을 마치지 못했습니다. 지금 목록은 그대로입니다. 다시 해 주세요." };
  }
}

/** 화면이 저장을 그만둘 때(창을 닫는 등): 그 판을 failed 로 */
export async function abortHsSaveAction(kind: HsListKind, versionId: number): Promise<{ ok: true } | Fail> {
  const g = await gate();
  if (!g.ok) return g;
  if (kind !== "hs_codes" && kind !== "std_names") return { ok: false, message: "잘못된 요청입니다." };
  await failHsVersion(createSupabaseAdminClient(), kind, Number(versionId), "화면에서 그만둠").catch(() => undefined);
  return { ok: true };
}
