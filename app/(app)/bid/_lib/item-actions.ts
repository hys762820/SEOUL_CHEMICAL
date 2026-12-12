"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import type { ActionState } from "./actions";
import { addItem, setItemActive } from "./items";

/** 품목을 추가한다(내용은 items.ts 의 addItem). name 은 찾기 목록에서 고를 때만 함께 온다. */
export async function addItemAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();
  const result = await addItem(String(formData.get("no") ?? ""), String(formData.get("name") ?? ""), user.email);
  if (result.ok) refresh();
  return result;
}

/** 품목을 켜거나 끈다. 지우지 않는다(과거 공고와의 연결을 지키기 위해). */
export async function toggleItemAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "품목을 찾을 수 없습니다." };
  const result = await setItemActive({ id }, formData.get("active") === "1", user.email);
  if (result.ok) refresh();
  return result;
}
