"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";
import { getNotice } from "./queries";

/** 톤당 금액으로 받을 수 있는 가장 큰 값. 잘못 넣은 총액을 걸러 낸다. */
const MAX_PER_TON = 100_000_000;

/** 빈 칸이면 null, 숫자가 아니거나 범위를 벗어나면 "bad" */
function parseWon(raw: FormDataEntryValue | null): number | null | "bad" {
  const text = String(raw ?? "").replace(/[,\s원]/g, "");
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_PER_TON) return "bad";
  return Math.round(value);
}

/** 공고의 원가, 검토 단가, 메모를 저장한다. 세 칸을 모두 비우면 지운다. */
export async function saveCostAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireAllowedUser();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "공고를 찾을 수 없습니다." };

  const cost = parseWon(formData.get("cost"));
  const reviewPrice = parseWon(formData.get("review_price"));
  if (cost === "bad") return { ok: false, message: "원가는 톤당 금액을 숫자로 적어 주세요." };
  if (reviewPrice === "bad") return { ok: false, message: "검토 단가는 톤당 금액을 숫자로 적어 주세요." };
  const memo = String(formData.get("memo") ?? "").trim().slice(0, 500) || null;

  const notice = await getNotice(id);
  if (!notice) return { ok: false, message: "공고를 찾을 수 없습니다." };

  const db = createSupabaseAdminClient();
  if (cost === null && reviewPrice === null && memo === null) {
    const { error } = await db.from("bid_notice_costs").delete().eq("source", notice.source).eq("notice_no", notice.notice_no);
    if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
    refresh();
    return { ok: true, message: "비웠습니다." };
  }

  const { error } = await db.from("bid_notice_costs").upsert(
    {
      source: notice.source,
      notice_no: notice.notice_no,
      item_id: notice.matched_item_id,
      cost_per_ton: cost,
      review_price: reviewPrice,
      memo,
      updated_by: user.email,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "source,notice_no" },
  );
  if (error) return { ok: false, message: `저장하지 못했습니다: ${error.message}` };
  refresh();
  return { ok: true, message: "저장했습니다." };
}
