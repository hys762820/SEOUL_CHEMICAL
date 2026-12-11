"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { rebuildAnalysisStep, REBUILD_STEPS } from "./analysis";
import { currentSource } from "./queries";

export type RebuildResult = { ok: boolean; next: number | null; message: string };

/** 전체 다시 집계의 한 단계. 화면이 next 가 null 이 될 때까지 되풀이해 부른다. */
export async function rebuildAnalysisStepAction(step: number): Promise<RebuildResult> {
  await requireAllowedUser();
  const current = Math.floor(Number(step));
  if (!Number.isInteger(current) || current < 0 || current >= REBUILD_STEPS) return { ok: false, next: null, message: "단계 값이 잘못되었습니다." };
  try {
    const next = await rebuildAnalysisStep(createSupabaseAdminClient(), currentSource(), current);
    if (next === null) refresh();
    return { ok: true, next, message: next === null ? "전체를 다시 집계했습니다." : "집계하는 중입니다." };
  } catch (caught) {
    return { ok: false, next: null, message: caught instanceof Error ? caught.message : "집계하지 못했습니다." };
  }
}
