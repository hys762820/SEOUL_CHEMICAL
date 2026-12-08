"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";
import { checkItemNo } from "./items";

/**
 * 품목을 추가한다. 세부품명번호(숫자 10자리)로 등록하고, 이름은 조달청 물품 목록의 세부품명을 쓴다.
 * name 은 찾기 목록에서 고를 때만 함께 온다. 조달청에 번호를 묻지 못했을 때 이 이름으로 등록한다.
 */
export async function addItemAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();

  const name = String(formData.get("name") ?? "").trim();
  const no = String(formData.get("no") ?? "").replace(/[\s-]/g, "");
  if (!/^\d{10}$/.test(no)) return { ok: false, message: "세부품명번호는 숫자 10자리입니다." };

  const db = createSupabaseAdminClient();
  const { data: same, error: sameError } = await db.from("bid_items").select("id, name, detail_item_no, is_active").eq("detail_item_no", no).order("id").limit(1);
  if (sameError) return { ok: false, message: `품목을 확인하지 못했습니다: ${sameError.message}` };
  const existing = (same ?? [])[0];
  if (existing) {
    if (existing.is_active) return { ok: false, message: `이미 등록된 품목입니다: ${existing.name} (${existing.detail_item_no})` };
    // 꺼 둔 품목과 같으면 새로 만들지 않고 다시 켠다.
    const { error } = await db.from("bid_items").update({ is_active: true, updated_by: user.email, updated_at: new Date().toISOString() }).eq("id", existing.id);
    if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
    refresh();
    return { ok: true, message: `꺼 두었던 품목 '${existing.name}'을 다시 켰습니다.` };
  }

  const checked = await checkItemNo(no, user.email);
  if (checked.status === "missing") return { ok: false, message: `조달청 물품 목록에 없는 번호입니다: ${no}. 번호를 다시 확인해 주세요.` };
  if (checked.status === "unknown" && !name) return { ok: false, message: `조달청에서 번호를 확인하지 못해 추가하지 않았습니다. 잠시 뒤 다시 해 주세요. (${checked.reason})` };
  const official = checked.status === "found" ? checked.item.name : name.slice(0, 50);

  // 이름이 같고 번호가 다른 품목이 조달청 목록에 있다(예: 소금). 표에서 이름이 겹치지 않게 번호를 붙인다.
  const { data: sameName, error: nameError } = await db.from("bid_items").select("id").eq("name", official).limit(1);
  if (nameError) return { ok: false, message: `품목을 확인하지 못했습니다: ${nameError.message}` };
  const saveName = sameName?.length ? `${official} ${no}` : official;

  const { error } = await db.from("bid_items").insert({ name: saveName, detail_item_no: no, is_active: true, updated_by: user.email, updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  refresh();
  const notes = [
    checked.status === "found" && !checked.item.inUse ? "조달청이 지금은 쓰지 않는 번호라 새 공고가 없을 수 있습니다." : "",
    checked.status === "unknown" ? "조달청에서 번호를 확인하지는 못했습니다." : "",
  ].filter(Boolean);
  return { ok: true, message: [`'${saveName}'(${no})을 추가했습니다. 다음 수집부터 이 품목의 공고를 받습니다.`, ...notes].join(" ") };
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
