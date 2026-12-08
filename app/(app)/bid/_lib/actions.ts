"use server";

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getG2bClient, getG2bMode } from "../_adapters/g2b";
import { assertG2bRoom, G2B_DAILY_LIMIT, recordUsage } from "./usage";
import { fetchNoticeContracts, runBackfillChunk, saveContracts, type BackfillResult } from "./backfill";
import { contractBase } from "./trend";
import { collectBids, saveOpening } from "./collect";
import { refreshAnalysis } from "./analysis";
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
  const cap = Math.min(G2B_DAILY_LIMIT, Math.max(0, Math.floor(Number(dailyCap) || 0)));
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
    // 업체 분석에 바로 반영한다. 실패해도 순위는 받은 것이므로 넘어간다(업체 분석 화면에서 다시 할 수 있다).
    await refreshAnalysis(db, "g2b", 20_000).catch(() => undefined);
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : "순위를 받지 못했습니다." };
  } finally {
    await recordUsage("g2b", "전체 순위 받기", client.callCount());
  }
  refresh();
  return { ok: true, message: "전체 순위를 받았습니다." };
}

/** 업체 이름을 받으러 계약 목록을 부르는 횟수의 상한 */
const MAX_SUPPLIER_LOOKUPS = 3;

/**
 * 개찰 결과 1건의 계약(실제 공급 업체)을 찾는다.
 * 1. 공고번호로 계약을 찾는다(API 1회). 계약 금액과 계약일이 온다.
 * 2. 계약 업체 이름은 거기에 없어, 찾은 계약의 계약일 하루를 계약명으로 다시 찾아 받는다(계약마다 1회, 최대 3회).
 *    다시 찾은 줄은 계약번호로 맞춘다. 2024년 이전 계약은 그 응답의 공고번호가 형식이 달라(13자리) 공고번호로는 맞지 않는다.
 */
export async function findContractAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAllowedUser();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { ok: false, message: "개찰 결과를 찾을 수 없습니다." };

  const db = createSupabaseAdminClient();
  const { data: result, error } = await db.from("bid_results").select("source, notice_no").eq("id", id).maybeSingle();
  if (error || !result) return { ok: false, message: "개찰 결과를 찾을 수 없습니다." };
  if (result.source !== "g2b" || getG2bMode() !== "real") return { ok: false, message: "샘플 자료에서는 찾을 수 없습니다." };
  const { data: notice } = await db.from("bid_notices").select("matched_item_id").eq("source", "g2b").eq("notice_no", result.notice_no).eq("is_latest", true).maybeSingle();

  let found = 0;
  let named = 0;
  const client = getG2bClient();
  try {
    await assertG2bRoom(1 + MAX_SUPPLIER_LOOKUPS);
    const contracts = await fetchNoticeContracts(client, db, "g2b", result.notice_no);
    found = contracts.length;

    // 같은 계약의 변경 계약은 업체가 같으므로 계약마다 처음 것 하나만 찾는다.
    const firstOfEach = new Map<string, (typeof contracts)[number]>();
    for (const contract of contracts) {
      const key = contractBase(contract.contractNo);
      const current = firstOfEach.get(key);
      if (!current || contract.contractNo < current.contractNo) firstOfEach.set(key, contract);
    }
    for (const contract of [...firstOfEach.values()].slice(0, MAX_SUPPLIER_LOOKUPS)) {
      if (!contract.contractDate) continue;
      const from = new Date(`${contract.contractDate}T00:00:00+09:00`);
      const to = new Date(from.getTime() + 24 * 60 * 60 * 1000 - 60 * 1000);
      const base = contractBase(contract.contractNo);
      const detailed = (await client.listContracts({ from, to, keyword: contract.name }))
        .filter((row) => contractBase(row.contractNo) === base)
        // 공고와 이어지게 우리 공고번호로 적는다.
        .map((row) => ({ ...row, noticeNo: result.notice_no }));
      await saveContracts(db, "g2b", detailed, (notice?.matched_item_id as number | null) ?? null);
      named += detailed.filter((row) => row.suppliers.length > 0).length;
    }
  } catch (caught) {
    return { ok: false, message: caught instanceof Error ? caught.message : "계약을 찾지 못했습니다." };
  } finally {
    await recordUsage("g2b", "계약 찾기", client.callCount());
  }
  refresh();
  if (found === 0) return { ok: false, message: "나라장터에 이 공고의 계약이 아직 없습니다. 계약 전일 수 있습니다." };
  return { ok: true, message: named > 0 ? `계약 ${found}건을 찾고 계약 업체 이름을 받았습니다.` : `계약 ${found}건을 찾았습니다. 계약 업체 이름은 받지 못했습니다.` };
}
