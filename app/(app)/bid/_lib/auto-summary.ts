import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { defaultSummaryModel, getSummarizer } from "../_adapters/claude";
import type { NoticeRow } from "./queries";
import { NoNoticeDocumentError, pdfFilesOf, summarizeNotice } from "./summary";
import { recordUsage, summaryDailyLimit, usedToday } from "./usage";

/**
 * 수집할 때 마감 전 공고의 공고서를 자동으로 요약한다.
 * - 요약이 아직 없고, PDF 공고서가 있고, 취소되지 않은 최신 차수만 한다. 정정 공고는 새 차수라 다시 요약된다.
 * - 한 공고는 한 번만 시도한다. 실패한 공고는 화면의 '요약 만들기'로 다시 만든다.
 * - 첨부된 PDF에 공고서가 없는 공고는 AI를 부르지 않고 건너뛴다(공고문이 hwp로만 올라온 공고).
 * - 하루 요약 횟수 상한을 지킨다. 기본 모델(가장 싼 것)을 쓴다.
 * - 실제 AI를 쓸 때만 한다. 샘플 요약은 자동으로 만들지 않는다.
 */

type Db = ReturnType<typeof createSupabaseAdminClient>;

/** 동시에 요약하는 공고 수 */
const CONCURRENCY = 2;
/** 자동 요약을 누가 만들었는지 적는 이름 */
export const AUTO_SUMMARY_BY = "자동 요약";

export type AutoSummaryResult = { made: number; failed: number; skipped: number; note: string };

export async function autoSummarize(db: Db, source: string, now: Date, limit: number): Promise<AutoSummaryResult> {
  const none: AutoSummaryResult = { made: 0, failed: 0, skipped: 0, note: "" };
  if (source !== "g2b" || getSummarizer().mode !== "real") return none;

  try {
    const room = summaryDailyLimit() - (await usedToday("claude", now));
    if (room <= 0) return { ...none, note: "오늘 요약 상한에 닿아 자동 요약은 하지 않았습니다." };

    const { data, error } = await db
      .from("bid_notices")
      .select("*")
      .eq("source", source)
      .eq("is_latest", true)
      .is("summary_tried_at", null)
      .gt("bid_close_at", now.toISOString())
      .order("bid_close_at")
      .limit(100);
    if (error) throw new Error(error.message);
    const open = ((data ?? []) as NoticeRow[]).filter((notice) => notice.notice_kind !== "취소공고" && pdfFilesOf(notice).length > 0);
    if (open.length === 0) return none;

    const { data: existing, error: existingError } = await db
      .from("bid_notice_summaries")
      .select("notice_id")
      .in("notice_id", open.map((notice) => notice.id));
    if (existingError) throw new Error(existingError.message);
    const done = new Set((existing ?? []).map((row) => row.notice_id as number));
    const targets = open.filter((notice) => !done.has(notice.id)).slice(0, Math.min(limit, room));
    if (targets.length === 0) return none;

    const model = defaultSummaryModel();
    let made = 0;
    let failed = 0;
    let skipped = 0;
    for (let i = 0; i < targets.length; i += CONCURRENCY) {
      const batch = targets.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (notice) => {
          // 먼저 시도했다고 적어, 중간에 끊겨도 같은 공고를 되풀이하지 않는다.
          await db.from("bid_notices").update({ summary_tried_at: new Date().toISOString() }).eq("id", notice.id);
          try {
            const summary = await summarizeNotice(notice, model, AUTO_SUMMARY_BY);
            await recordUsage("claude", `참가자격 요약(${summary.model}, 자동)`, 1, AUTO_SUMMARY_BY);
            return "made" as const;
          } catch (caught) {
            if (caught instanceof NoNoticeDocumentError) return "skipped" as const;
            console.error(`[bid] 자동 요약 실패(${notice.notice_no}):`, caught instanceof Error ? caught.message : caught);
            return "failed" as const;
          }
        }),
      );
      made += results.filter((result) => result === "made").length;
      failed += results.filter((result) => result === "failed").length;
      skipped += results.filter((result) => result === "skipped").length;
    }
    const notes = [
      failed > 0 ? `요약하지 못한 공고 ${failed}건은 공고 화면에서 직접 만들 수 있습니다.` : "",
      skipped > 0 ? `PDF 공고서가 없는 공고 ${skipped}건은 요약하지 않았습니다.` : "",
    ];
    return { made, failed, skipped, note: notes.filter(Boolean).join(" ") };
  } catch (caught) {
    console.error("[bid] 자동 요약 중단:", caught instanceof Error ? caught.message : caught);
    return { ...none, note: "자동 요약을 하지 못했습니다." };
  }
}
