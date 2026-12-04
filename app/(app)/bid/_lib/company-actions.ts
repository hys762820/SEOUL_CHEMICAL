"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";
import { rebuildAnalysisStep, REBUILD_STEPS, refreshAnalysis } from "./analysis";
import { currentSource } from "./queries";

/** 바뀐 개찰만 다시 집계한다. 조달청 API는 부르지 않는다. */
export async function refreshAnalysisAction(): Promise<ActionState> {
  await requireAllowedUser();
  try {
    const { remaining } = await refreshAnalysis(createSupabaseAdminClient(), currentSource());
    refresh();
    return remaining > 0 ? { ok: true, message: `집계했습니다. 아직 ${remaining.toLocaleString("ko-KR")}건이 남아 있습니다. 한 번 더 눌러 주세요.` } : { ok: true, message: "집계했습니다. 남은 개찰이 없습니다." };
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : "집계하지 못했습니다." };
  }
}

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
