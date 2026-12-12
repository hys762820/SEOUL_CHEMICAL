"use server";

import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { reviewStatuses, type ReviewTarget } from "./review-priority";

const tables = { change: "regulation_changes", notice: "regulation_law_notices", overseas: "regulation_overseas_docs" };
const table = "regulation_review_events";
export type ReviewEvent = { id: number; created_at: string; status: string; note: string; reviewer: string };
export type ReviewResult = { rows?: ReviewEvent[]; error?: string };

function valid(target: ReviewTarget, id: number) {
  return typeof target === "string" && Object.hasOwn(tables, target) && Number.isSafeInteger(id) && id > 0;
}

export async function reviewHistory(target: ReviewTarget, id: number): Promise<ReviewResult> {
  await requireAllowedUser();
  if (!valid(target, id)) return { error: "잘못된 문서입니다." };
  const { data, error } = await createSupabaseAdminClient().from(table)
    .select("id,created_at,status,note,reviewer").eq("target", target).eq("target_id", id)
    .order("id", { ascending: false }).limit(50);
  if (error) return { error: ["PGRST205", "42P01"].includes(error.code)
    ? "검토 이력 저장소가 아직 준비되지 않았습니다." : "이력을 불러오지 못했습니다." };
  return { rows: data ?? [] };
}

export async function recordReview(target: ReviewTarget, id: number, status: string, note: string): Promise<ReviewResult> {
  const user = await requireAllowedUser();
  if (!valid(target, id) || !reviewStatuses.includes(status) || typeof note !== "string" ||
      !note.trim() || note.length > 500) return { error: "상태와 검토 내용을 확인하세요." };
  const db = createSupabaseAdminClient();
  const source = await db.from(tables[target]).select("id").eq("id", id).maybeSingle();
  if (source.error || !source.data) return { error: "대상 문서를 확인할 수 없습니다." };
  const { data, error } = await db.from(table).insert({
    target, target_id: id, status, note: note.trim(), reviewer: user.email,
  }).select("id,created_at,status,note,reviewer").single();
  return error || !data ? { error: "저장하지 못했습니다. 이력을 다시 확인하세요." } : { rows: [data] };
}
