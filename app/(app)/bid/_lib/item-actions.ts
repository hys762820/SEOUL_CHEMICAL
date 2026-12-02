"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";

/** 품목을 추가한다. 세부품명번호(숫자 10자리)가 꼭 있어야 한다. */
export async function addItemAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();

  const name = String(formData.get("name") ?? "").trim();
  const no = String(formData.get("no") ?? "").replace(/[\s-]/g, "");
  if (name.length < 1 || name.length > 50) return { ok: false, message: "품목 이름을 1~50자로 적어 주세요." };
  if (!/^\d{10}$/.test(no)) return { ok: false, message: "세부품명번호는 숫자 10자리입니다." };

  const db = createSupabaseAdminClient();
  const { data: same, error: sameError } = await db.from("bid_items").select("id, name, detail_item_no, is_active").or(`detail_item_no.eq.${no},name.eq.${name.replace(/[,()]/g, " ")}`);
  if (sameError) return { ok: false, message: `품목을 확인하지 못했습니다: ${sameError.message}` };
  const existing = (same ?? [])[0];
  if (existing) {
    if (existing.is_active) return { ok: false, message: `이미 등록된 품목입니다: ${existing.name} (${existing.detail_item_no ?? "번호 없음"})` };
    // 꺼 둔 품목과 같으면 새로 만들지 않고 다시 켠다.
    const { error } = await db.from("bid_items").update({ is_active: true, updated_by: user.email, updated_at: new Date().toISOString() }).eq("id", existing.id);
    if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
    refresh();
    return { ok: true, message: `꺼 두었던 품목 '${existing.name}'을 다시 켰습니다.` };
  }

  const { error } = await db.from("bid_items").insert({ name, detail_item_no: no, is_active: true, updated_by: user.email, updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  refresh();
  return { ok: true, message: `'${name}'을 추가했습니다. 다음 수집부터 이 품목의 공고를 받습니다.` };
}

/** 품목을 켜거나 끈다. 지우지 않는다(과거 공고와의 연결을 지키기 위해). */
export async function toggleItemAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();
  const id = Number(formData.get("id"));
  const active = formData.get("active") === "1";
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "품목을 찾을 수 없습니다." };

  const db = createSupabaseAdminClient();
  const { error } = await db.from("bid_items").update({ is_active: active, updated_by: user.email, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  refresh();
  return { ok: true, message: active ? "다시 켰습니다." : "껐습니다." };
}
