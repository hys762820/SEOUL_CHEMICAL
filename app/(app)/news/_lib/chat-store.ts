// 이 파일은 뉴스 대화창 질문 기록(news_chat_logs 표) 읽고 쓰기 역할을 한다. (서버 전용)
// 직원별 오늘(서울 기준) 질문 수를 세고, 질문할 때마다 한 줄 남긴다. 답변 내용은 남기지 않는다.
// 한 줄에는 AI 사용량(토큰·검색 횟수)과 정가로 계산한 비용(달러)도 남긴다. 한 달 비용은 monthChatCost 로 본다.
// 표가 아직 없으면(마이그레이션 반영 전) 횟수 제한 없이 동작하고 기록만 건너뛴다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ChatUsage } from "../_adapters/news-chat";

const TABLE = "news_chat_logs";

/** 표가 아직 없다는 오류인지 */
function isMissingTable(error: { code?: string; message?: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message ?? "");
}

/** 오늘 0시(서울)의 ISO 시각 */
function seoulTodayStart(now = new Date()): string {
  const seoul = new Date(now.getTime() + 9 * 60 * 60 * 1000); // 서울 시각을 UTC 칸에 놓고 날짜만 쓴다
  const start = Date.UTC(seoul.getUTCFullYear(), seoul.getUTCMonth(), seoul.getUTCDate()) - 9 * 60 * 60 * 1000;
  return new Date(start).toISOString();
}

/**
 * 이 직원이 오늘 쓴 질문 수: 답을 받은 질문과, 답은 못 받았지만 인터넷 검색까지 해서 비용이 든 질문.
 * (AI 가 바빠서 바로 실패한 질문처럼 비용이 거의 없는 실패는 세지 않는다.) 표가 없으면 0.
 * 사용량 칸이 아직 없으면(마이그레이션 반영 전) 답을 받은 질문만 센다. 그 밖의 읽기 오류는 오류로 알린다.
 */
export async function countTodayQuestions(email: string): Promise<number> {
  const query = (withSearchFailures: boolean) => {
    const q = createSupabaseAdminClient()
      .from(TABLE)
      .select("id", { count: "exact", head: true })
      .eq("user_email", email)
      .gte("asked_at", seoulTodayStart());
    return withSearchFailures ? q.or("ok.eq.true,web_searches.gt.0") : q.eq("ok", true);
  };
  let { count, error } = await query(true);
  if (error && isMissingColumn(error)) ({ count, error } = await query(false));
  if (error) {
    if (isMissingTable(error)) return 0;
    throw new Error(`질문 기록 읽기 실패: ${error.message}`);
  }
  return count ?? 0;
}


/** 사용량 칸이 아직 없다는 오류인지 (사용량 마이그레이션 반영 전) */
function isMissingColumn(error: { code?: string; message?: string }): boolean {
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|could not find the .* column/i.test(error.message ?? "");
}

/** 사용량을 표의 칸 이름으로 바꾼다 */
function usageColumns(usage: ChatUsage | undefined) {
  if (!usage) return {};
  return {
    model: usage.model,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    cache_read_tokens: usage.cacheReadTokens,
    cache_write_tokens: usage.cacheWriteTokens,
    web_searches: usage.webSearches,
    cost_usd: usage.costUsd,
  };
}

/**
 * 질문 한 줄 기록 (AI 사용량·비용 포함). 실패해도 답은 보여 주므로 오류를 던지지 않는다.
 * 사용량 칸이 아직 없으면(마이그레이션 반영 전) 사용량 없이 다시 기록해 질문 수 세기는 그대로 되게 한다.
 */
export async function logQuestion(entry: {
  email: string;
  question: string;
  usedWeb: boolean;
  ok: boolean;
  error?: string;
  usage?: ChatUsage;
}) {
  const base = {
    user_email: entry.email,
    question: entry.question,
    used_web: entry.usedWeb,
    ok: entry.ok,
    error: entry.error ?? null,
  };
  const db = createSupabaseAdminClient();
  let { error } = await db.from(TABLE).insert({ ...base, ...usageColumns(entry.usage) });
  if (error && entry.usage && isMissingColumn(error)) ({ error } = await db.from(TABLE).insert(base));
  if (error && !isMissingTable(error)) console.error(`[news-chat] 질문 기록 실패: ${error.message}`);
}

/** 이번 달(서울 기준 1일 0시부터) 뉴스 대화창 비용 합계. 표나 칸이 없으면 null. */
export async function monthChatCost(now = new Date()): Promise<{ questions: number; costUsd: number } | null> {
  const seoul = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const monthStart = new Date(Date.UTC(seoul.getUTCFullYear(), seoul.getUTCMonth(), 1) - 9 * 60 * 60 * 1000).toISOString();
  const { data, error } = await createSupabaseAdminClient().from(TABLE).select("cost_usd").gte("asked_at", monthStart);
  if (error) {
    if (isMissingTable(error) || isMissingColumn(error)) return null;
    throw new Error(`질문 비용 읽기 실패: ${error.message}`);
  }
  const rows = data ?? [];
  const costUsd = rows.reduce((sum, r) => sum + Number(r.cost_usd ?? 0), 0);
  return { questions: rows.length, costUsd: Math.round(costUsd * 100) / 100 };
}
