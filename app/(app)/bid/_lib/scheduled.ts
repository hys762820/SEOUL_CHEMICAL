import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getG2bClient } from "../_adapters/g2b";
import { BACKFILL_SOURCE, DEFAULT_DAILY_CAP, runBackfillChunk } from "./backfill";
import { collectBids, type CollectSummary } from "./collect";
import { fillMissingSuppliers } from "./contract-suppliers";
import { recordUsage, usedToday } from "./usage";

/*
 * 예약 실행(Vercel Schedules, 1시간마다)이 부르는 함수. 권한 확인(CRON_SECRET)은 예약 실행 경로가 먼저 한다.
 * - runScheduledCollect: '지금 수집'과 같은 일(공고, 개찰, 낙찰자, 품목 수량, 참가 제한, 기초금액, AI 요약, 업체 분석)
 * - runScheduledBackfill: 과거 자료 받기 한 번 분량과, 최근 계약의 업체 이름 채우기
 * 둘 다 실행마다 collection_runs 에 한 줄을 남긴다(실패해도 남긴다).
 */

/** 한 번 실행에 과거 자료 받기로 쓰는 호출 수의 상한. 1시간마다 돌면 하루 9,600회까지다. */
export const SCHEDULED_BACKFILL_CALLS = 400;
/** 과거 자료 받기의 한 묶음 크기. 묶음마다 진행 상황을 다시 읽으므로 너무 작게 두지 않는다. */
const SCHEDULED_BACKFILL_CHUNK = 50;
/** 한 번 실행에 업체 이름 채우기로 쓰는 호출 수의 상한 */
export const SCHEDULED_SUPPLIER_CALLS = 30;
/** 업체 이름 채우기를 부를 때 쓰는 collection_runs 출처 이름 */
export const SUPPLIER_SOURCE = "g2b-bids-suppliers";

export async function runScheduledCollect(): Promise<CollectSummary> {
  // collectBids 가 실행 기록(collection_runs, 출처 g2b-bids)과 호출 수를 남긴다.
  return collectBids({ auto: true });
}

export type ScheduledBackfillSummary = { ok: boolean; message: string };

/**
 * 과거 자료를 SCHEDULED_BACKFILL_CALLS 회 또는 budgetMs 동안 받고, 남은 시간에 최근 계약의 업체 이름을 채운다.
 * 하루 상한은 화면의 기본값(DEFAULT_DAILY_CAP)과 같고, 그날 다른 일에 쓴 호출도 함께 센다.
 */
export async function runScheduledBackfill(budgetMs: number): Promise<ScheduledBackfillSummary> {
  const startedAt = new Date();
  const deadline = startedAt.getTime() + budgetMs;

  if (getG2bClient().mode !== "real") {
    const message = "샘플 자료 상태라 건너뜀(공공데이터포털 인증키 없음)";
    await recordCollectionRun({ source: BACKFILL_SOURCE, startedAt, success: true, itemCount: 0, note: `예약 실행. ${message}` });
    return { ok: true, message };
  }

  // 1) 과거 자료 받기
  let calls = 0;
  let saved = 0;
  let backfillNote = "";
  let backfillError: string | null = null;
  while (calls < SCHEDULED_BACKFILL_CALLS && Date.now() < deadline) {
    const result = await runBackfillChunk({
      dailyCap: DEFAULT_DAILY_CAP,
      withContracts: true,
      chunkCalls: Math.min(SCHEDULED_BACKFILL_CHUNK, SCHEDULED_BACKFILL_CALLS - calls),
      auto: true,
    });
    calls += result.calls ?? 0;
    saved += result.saved ?? 0;
    backfillNote = result.message;
    if (!result.ok) {
      backfillError = result.message;
      break;
    }
    // 받을 것이 없거나 오늘 상한에 닿았거나, 이번 묶음에서 아무것도 부르지 않았으면 멈춘다.
    if (result.stop || (result.calls ?? 0) === 0) break;
  }
  await recordCollectionRun({
    source: BACKFILL_SOURCE,
    startedAt,
    success: backfillError === null,
    error: backfillError ?? undefined,
    itemCount: saved,
    note: `예약 실행. 호출 ${calls}회, ${saved}건. ${backfillError ? "" : backfillNote}`.trim(),
  });

  // 2) 최근 계약의 업체 이름 채우기. 과거 자료 받기가 실패해도 따로 한다.
  const supplierStarted = new Date();
  const client = getG2bClient();
  let supplierNote: string;
  let namedCount = 0;
  try {
    const room = DEFAULT_DAILY_CAP - (await usedToday("g2b", supplierStarted));
    const maxCalls = Math.min(SCHEDULED_SUPPLIER_CALLS, room);
    if (Date.now() >= deadline || maxCalls <= 0) {
      supplierNote = Date.now() >= deadline ? "시간이 모자라 다음 실행으로 미룸" : "오늘 상한에 닿아 건너뜀";
    } else {
      const { checked, named } = await fillMissingSuppliers(client, createSupabaseAdminClient(), supplierStarted, maxCalls);
      namedCount = named;
      supplierNote = `공고 ${checked}건을 찾아 계약 ${named}건의 업체 이름을 받음`;
    }
    await recordCollectionRun({ source: SUPPLIER_SOURCE, startedAt: supplierStarted, success: true, itemCount: namedCount, note: `예약 실행. ${supplierNote}. 호출 ${client.callCount()}회` });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "알 수 없는 오류";
    supplierNote = `업체 이름 채우기 실패: ${message}`;
    await recordCollectionRun({ source: SUPPLIER_SOURCE, startedAt: supplierStarted, success: false, error: message, note: `예약 실행. 호출 ${client.callCount()}회 뒤 중단` });
  } finally {
    await recordUsage("g2b", "계약 업체 받기(자동)", client.callCount());
  }

  return { ok: backfillError === null, message: `과거 자료: 호출 ${calls}회, ${saved}건${backfillError ? ` (멈춤: ${backfillError})` : ""}. ${supplierNote}` };
}
