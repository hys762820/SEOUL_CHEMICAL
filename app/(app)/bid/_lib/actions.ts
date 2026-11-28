"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getG2bClient, getG2bMode } from "../_adapters/g2b";
import { assertG2bRoom, recordUsage } from "./usage";
import { runBackfillChunk, saveContracts, type BackfillResult } from "./backfill";
import { collectBids, saveOpening } from "./collect";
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

/** 과거 자료를 한 묶음 받는다. 화면이 되풀이해 부른다. */
export async function backfillChunkAction(dailyCap: number, withContracts: boolean): Promise<BackfillResult> {
  await requireAllowedUser();
  const cap = Math.min(900, Math.max(0, Math.floor(Number(dailyCap) || 0)));
  if (cap < 10) return { ok: false, stop: true, message: "오늘 상한은 10회 이상이어야 합니다.", state: null };
  return runBackfillChunk({ dailyCap: cap, withContracts: withContracts === true });
}

/** 개찰 결과 1건의 전체 순위·기초금액·예정가격을 받는다(API 3회). */
export async function fetchRanksAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAllowedUser();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "개찰 결과를 찾을 수 없습니다." };

  const db = createSupabaseAdminClient();
  const { data: result, error } = await db.from("bid_results").select("source, notice_no, notice_ord").eq("id", id).maybeSingle();
  if (error || !result) return { ok: false, message: "개찰 결과를 찾을 수 없습니다." };
  if (result.source !== "g2b" || getG2bMode() !== "real") return { ok: false, message: "샘플 자료에서는 받을 수 없습니다." };

  const client = getG2bClient();
  try {
    await assertG2bRoom(3);
    const openings = await client.getOpenings(result.notice_no, result.notice_ord);
    if (openings.length === 0) return { ok: false, message: "나라장터에 이 공고의 순위 자료가 없습니다." };
    for (const opening of openings) await saveOpening(db, "g2b", opening);
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : "순위를 받지 못했습니다." };
  } finally {
    await recordUsage("g2b", "전체 순위 받기", client.callCount());
  }
  refresh();
  return { ok: true, message: "전체 순위를 받았습니다." };
}

/**
 * 개찰 결과 1건의 계약(실제 공급 업체)을 찾는다.
 * 계약 목록은 공고번호로 찾을 수 없어, 낙찰일부터 5주를 계약명(공고명)으로 찾고 공고번호가 같은 것만 저장한다(API 최대 5회).
 */
export async function findContractAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAllowedUser();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "개찰 결과를 찾을 수 없습니다." };

  const db = createSupabaseAdminClient();
  const { data: result, error } = await db.from("bid_results").select("source, notice_no, opened_at, final_award_date").eq("id", id).maybeSingle();
  if (error || !result) return { ok: false, message: "개찰 결과를 찾을 수 없습니다." };
  if (result.source !== "g2b" || getG2bMode() !== "real") return { ok: false, message: "샘플 자료에서는 찾을 수 없습니다." };
  const { data: notice } = await db.from("bid_notices").select("notice_name, matched_item_id").eq("source", "g2b").eq("notice_no", result.notice_no).eq("is_latest", true).maybeSingle();
  if (!notice) return { ok: false, message: "이 낙찰의 공고를 아직 받지 않았습니다." };

  const startDay = result.final_award_date ?? (result.opened_at ? new Date(new Date(result.opened_at).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10) : null);
  if (!startDay) return { ok: false, message: "낙찰일을 알 수 없어 계약을 찾지 못했습니다." };

  const week = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  let found = 0;
  const client = getG2bClient();
  try {
    await assertG2bRoom(5);
    for (let i = 0; i < 5 && found === 0; i++) {
      const from = new Date(new Date(`${startDay}T00:00:00+09:00`).getTime() + i * week);
      if (from.getTime() > now) break;
      const to = new Date(Math.min(from.getTime() + week - 60 * 1000, now));
      const contracts = (await client.listContracts({ from, to, keyword: notice.notice_name })).filter((contract) => contract.noticeNo === result.notice_no);
      await saveContracts(db, "g2b", contracts, notice.matched_item_id);
      found += contracts.length;
    }
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : "계약을 찾지 못했습니다." };
  } finally {
    await recordUsage("g2b", "계약 찾기", client.callCount());
  }
  refresh();
  return found > 0 ? { ok: true, message: `계약 ${found}건을 찾았습니다.` } : { ok: false, message: "낙찰일부터 5주 안에 이 공고의 계약이 없습니다. 아직 계약 전일 수 있습니다." };
}
