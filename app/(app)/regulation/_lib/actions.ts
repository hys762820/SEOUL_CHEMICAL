"use server";

// /regulation 화면의 서버 동작. 모두 requireAllowedUser()로 로그인과 허용 목록을 먼저 확인한다.
// DB는 서버에서만 secret 키 클라이언트로 읽고 쓴다. 바꾼 뒤 refresh()로 화면을 새로 그린다.

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { addRecipient, deleteRecipient, saveRecipientInfo, setRecipientEnabled } from "./recipients";

function toId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new Error("잘못된 요청입니다.");
  return id;
}

/** 변경 내역 한 줄을 확인했음으로 표시한다. */
export async function markChangeReviewed(id: number): Promise<void> {
  await requireAllowedUser();
  const db = createSupabaseAdminClient();
  const { error } = await db.from("regulation_changes").update({ reviewed: true }).eq("id", toId(id));
  if (error) throw new Error("확인 표시를 저장하지 못했습니다.");
  refresh();
}

export type AddRecipientState = { ok: boolean; message: string } | null;

/** 알림 받는 사람 추가 (useActionState용). 형식 오류·중복은 화면에 이유를 보여 준다. */
export async function addRecipientAction(_prev: AddRecipientState, formData: FormData): Promise<AddRecipientState> {
  await requireAllowedUser();
  const db = createSupabaseAdminClient();
  const result = await addRecipient(db, String(formData.get("email") ?? ""), String(formData.get("label") ?? ""));
  if (!result.ok) return { ok: false, message: result.error };
  refresh();
  return { ok: true, message: `${result.email} 을(를) 추가했습니다.` };
}

/** 받기 켜기·끄기·삭제의 결과(111단계: 실패하면 오류 화면 대신 한국어 한 문장. 원문은 서버 로그에만) */
export type RecipientActionResult = { ok: boolean; message: string };

/** 받기 켜기/끄기 */
export async function setRecipientEnabledAction(id: number, enabled: boolean): Promise<RecipientActionResult> {
  await requireAllowedUser();
  try {
    await setRecipientEnabled(createSupabaseAdminClient(), toId(id), enabled === true);
  } catch (e) {
    console.error("[규제] 받기 설정 바꾸기 실패:", e instanceof Error ? e.message : e);
    return { ok: false, message: "바꾸지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  refresh();
  return { ok: true, message: "" };
}

/** 이름·메모 저장 */
export async function saveRecipientInfoAction(id: number, label: string, memo: string | null): Promise<RecipientActionResult> {
  await requireAllowedUser();
  try {
    const r = await saveRecipientInfo(createSupabaseAdminClient(), toId(id), String(label ?? ""), memo == null ? null : String(memo));
    if (!r.ok) return { ok: false, message: r.error };
  } catch (e) {
    console.error("[규제] 받는 사람 이름·메모 저장 실패:", e instanceof Error ? e.message : e);
    return { ok: false, message: "저장하지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  refresh();
  return { ok: true, message: "저장했습니다" };
}

/** 받는 사람 삭제 */
export async function deleteRecipientAction(id: number): Promise<RecipientActionResult> {
  await requireAllowedUser();
  try {
    await deleteRecipient(createSupabaseAdminClient(), toId(id));
  } catch (e) {
    console.error("[규제] 받는 사람 삭제 실패:", e instanceof Error ? e.message : e);
    return { ok: false, message: "삭제하지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
  refresh();
  return { ok: true, message: "" };
}
