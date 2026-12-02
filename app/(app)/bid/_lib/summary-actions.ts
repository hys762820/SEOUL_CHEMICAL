"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { defaultSummaryModel, getSummarizer, isSummaryModel } from "../_adapters/claude";
import type { ActionState } from "./actions";
import { getNotice } from "./queries";
import { assertSampleSummaryAllowed } from "./sample-guard";
import { summarizeNotice } from "./summary";
import { assertSummaryRoom, recordUsage } from "./usage";

/** 공고서를 AI로 요약해 저장한다. 이미 있으면 새 것으로 바꾼다. */
export async function summarizeAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "공고를 찾을 수 없습니다." };
  const wanted = formData.get("model");
  const model = isSummaryModel(wanted) ? wanted : defaultSummaryModel();

  const notice = await getNotice(id);
  if (!notice) return { ok: false, message: "공고를 찾을 수 없습니다." };

  const real = getSummarizer().mode === "real";
  try {
    if (real) await assertSummaryRoom();
    else assertSampleSummaryAllowed(notice.source);
    const summary = await summarizeNotice(notice, model, user.email);
    if (real) await recordUsage("claude", `참가자격 요약(${summary.model})`, 1, user.email);
    refresh();
    const tokens = summary.input_tokens ? ` (입력 ${summary.input_tokens.toLocaleString()} · 출력 ${(summary.output_tokens ?? 0).toLocaleString()} 토큰)` : "";
    return { ok: true, message: `요약을 만들었습니다${tokens}.` };
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : "요약하지 못했습니다." };
  }
}

/** 요약이 읽은 톤수를 담당자가 확인한다. 확인한 뒤에만 톤당 단가 계산에 쓴다. */
export async function confirmTonsAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "공고를 찾을 수 없습니다." };

  const db = createSupabaseAdminClient();
  if (formData.get("clear") === "1") {
    const { error } = await db.from("bid_notice_summaries").update({ tons_confirmed_at: null, tons_confirmed_by: null }).eq("notice_id", id);
    if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
    refresh();
    return { ok: true, message: "확인을 취소했습니다." };
  }

  const tons = Number(String(formData.get("tons") ?? "").replace(/,/g, ""));
  if (!Number.isFinite(tons) || tons <= 0 || tons > 10_000_000) return { ok: false, message: "톤수를 숫자로 적어 주세요." };

  const { data, error } = await db
    .from("bid_notice_summaries")
    .update({ tons, tons_confirmed_at: new Date().toISOString(), tons_confirmed_by: user.email })
    .eq("notice_id", id)
    .select("notice_id");
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  if (!data?.length) return { ok: false, message: "먼저 요약을 만들어 주세요." };
  refresh();
  return { ok: true, message: "확인했습니다. 톤당 단가 계산에 이 톤수를 씁니다." };
}
