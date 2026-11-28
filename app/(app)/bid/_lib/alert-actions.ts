"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";

/** 알림을 확인 처리한다. id 가 없으면 확인하지 않은 알림 전부. */
export async function readAlertsAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAllowedUser();
  const raw = String(formData.get("id") ?? "");
  const id = raw ? Number(raw) : null;
  if (id !== null && (!Number.isInteger(id) || id <= 0)) return { ok: false, message: "알림을 찾을 수 없습니다." };

  const db = createSupabaseAdminClient();
  let query = db.from("bid_alerts").update({ read_at: new Date().toISOString() }).is("read_at", null);
  if (id !== null) query = query.eq("id", id);
  const { error } = await query;
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  refresh();
  return { ok: true, message: "" };
}
