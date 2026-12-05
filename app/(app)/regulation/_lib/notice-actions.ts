"use server";

// 입법예고·행정예고 [자세히 보기]를 펼칠 때 서버에서 부르는 동작(읽기만, 2026-12-04 27단계). requireAllowedUser()를 먼저 한다.
// 돌려주는 것은 저장된 예고 내용 원문 글자뿐이다(우리가 요약하지 않는다). 오류 원문은 돌려주지 않는다.

import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { NOTICES_TABLE } from "./law-notices";

export async function loadNoticeContent(id: number): Promise<{ ok: boolean; text: string }> {
  await requireAllowedUser();
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return { ok: false, text: "" };
  const { data, error } = await createSupabaseAdminClient().from(NOTICES_TABLE).select("content_text").eq("id", n).maybeSingle();
  if (error || !data?.content_text) return { ok: false, text: "" };
  return { ok: true, text: String(data.content_text) };
}
