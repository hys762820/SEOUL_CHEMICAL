"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";
import { refreshAnalysis } from "./company";
import { currentSource } from "./queries";

/** 업체 분석 표를 개찰 순위표에서 다시 만든다. 조달청 API는 부르지 않는다. */
export async function refreshAnalysisAction(): Promise<ActionState> {
  await requireAllowedUser();
  try {
    await refreshAnalysis(createSupabaseAdminClient(), currentSource());
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : "집계하지 못했습니다." };
  }
  refresh();
  return { ok: true, message: "다시 집계했습니다." };
}
