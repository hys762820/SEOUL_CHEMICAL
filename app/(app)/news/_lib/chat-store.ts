// 이 파일은 뉴스 대화창 질문 기록(news_chat_logs 표) 읽고 쓰기 역할을 한다. (서버 전용)
// 직원별 오늘(서울 기준) 질문 수를 세고, 질문할 때마다 한 줄 남긴다. 답변 내용은 남기지 않는다.
// 표가 아직 없으면(마이그레이션 반영 전) 횟수 제한 없이 동작하고 기록만 건너뛴다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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

/** 이 직원이 오늘 답을 받은 질문 수. AI 오류로 답을 못 받은 질문은 세지 않는다. 표가 없으면 0. 그 밖의 읽기 오류는 오류로 알린다. */
export async function countTodayQuestions(email: string): Promise<number> {
  const { count, error } = await createSupabaseAdminClient()
    .from(TABLE)
    .select("id", { count: "exact", head: true })
    .eq("user_email", email)
    .eq("ok", true)
    .gte("asked_at", seoulTodayStart());
  if (error) {
    if (isMissingTable(error)) return 0;
    throw new Error(`질문 기록 읽기 실패: ${error.message}`);
  }
  return count ?? 0;
}

/** 질문 한 줄 기록. 실패해도 답은 보여 주므로 오류를 던지지 않는다. */
export async function logQuestion(entry: { email: string; question: string; usedWeb: boolean; ok: boolean; error?: string }) {
  const { error } = await createSupabaseAdminClient().from(TABLE).insert({
    user_email: entry.email,
    question: entry.question,
    used_web: entry.usedWeb,
    ok: entry.ok,
    error: entry.error ?? null,
  });
  if (error && !isMissingTable(error)) console.error(`[news-chat] 질문 기록 실패: ${error.message}`);
}
