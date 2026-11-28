"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { collectBids } from "./collect";
import { isReviewStatus } from "./format";

export type ActionState = { ok: boolean; message: string } | null;

/** '지금 수집' 버튼. 시작일을 주면 그날부터 7일 치를 받는다. */
export async function collectNowAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAllowedUser();

  const raw = String(formData.get("from") ?? "").trim();
  let from: Date | undefined;
  if (raw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { ok: false, message: "시작일 형식이 맞지 않습니다." };
    from = new Date(`${raw}T00:00:00+09:00`);
    if (Number.isNaN(from.getTime())) return { ok: false, message: "시작일 형식이 맞지 않습니다." };
  }

  const summary = await collectBids({ from });
  refresh();
  return { ok: summary.ok, message: summary.mode === "sample" ? `[샘플] ${summary.message}` : summary.message };
}

/** 공고의 검토 상태와 메모를 바꾼다. */
export async function setReviewAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAllowedUser();

  const id = Number(formData.get("id"));
  const status = formData.get("status");
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "공고를 찾을 수 없습니다." };
  if (!isReviewStatus(status)) return { ok: false, message: "검토 상태가 맞지 않습니다." };

  const patch: Record<string, unknown> = { review_status: status, reviewed_at: new Date().toISOString() };
  // 메모 칸이 있는 폼(상세 화면)에서만 메모를 바꾼다.
  if (formData.has("memo")) patch.review_memo = String(formData.get("memo") ?? "").trim().slice(0, 1000) || null;

  const db = createSupabaseAdminClient();
  const { error } = await db.from("bid_notices").update(patch).eq("id", id);
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };

  refresh();
  return { ok: true, message: "저장했습니다." };
}
