"use server";

// 이 파일은 뉴스 화면의 "지금 수집" 버튼이 부르는 서버 동작 역할을 한다.
// 로그인과 허용 목록을 먼저 확인한 뒤, 매일 아침 예약 실행과 똑같은 수집을 한 번 돌린다.
// 무료 사용량(특히 NewsData 하루 200회)을 지키려고, 최근 10분 안에 뉴스 수집이 있었으면 다시 돌리지 않는다.

import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { runNewsCollection } from "./run-collection";

const COOLDOWN_MINUTES = 10;

export type CollectNowResult = { ok: boolean; message: string };

const LABEL: Record<string, string> = {
  "news-naver": "국내",
  "news-newsdata": "해외",
  "news-kotra": "KOTRA",
};

/** 최근 10분 안에 뉴스 수집 기록(collection_runs)이 있으면, 다시 누를 수 있을 때까지 남은 분을 돌려준다. 없으면 0. */
async function minutesUntilAllowed(): Promise<number> {
  const supabase = createSupabaseAdminClient();
  const since = new Date(Date.now() - COOLDOWN_MINUTES * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("collection_runs")
    .select("started_at")
    .like("source", "news-%")
    .gte("started_at", since)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error || !data?.length) return 0; // 기록을 못 읽었다고 수집을 막지는 않는다
  const allowedAt = new Date(data[0].started_at as string).getTime() + COOLDOWN_MINUTES * 60 * 1000;
  return Math.max(1, Math.ceil((allowedAt - Date.now()) / 60000));
}

/** 자주 나오는 오류를 알기 쉬운 말로 바꾼다. (자세한 원문은 collection_runs 표에 남아 있다) */
function friendlyError(message: string): string {
  if (/exceeded your assigned API credits|응답 429/.test(message)) {
    return "오늘 NewsData 무료 사용량(하루 200회)을 다 써서, 남은 품목은 내일 다시 수집됩니다";
  }
  return message;
}

export async function collectNewsNow(): Promise<CollectNowResult> {
  await requireAllowedUser();

  const wait = await minutesUntilAllowed();
  if (wait > 0) {
    return {
      ok: false,
      message: `무료 사용량을 아끼려고 수집은 ${COOLDOWN_MINUTES}분에 한 번만 할 수 있습니다. 약 ${wait}분 뒤에 다시 눌러 주세요. (지금 보이는 기사는 마지막으로 수집한 것입니다)`,
    };
  }

  const results = await runNewsCollection();
  const parts = results.map((r) => {
    const name = LABEL[r.source] ?? r.source;
    if (r.error) return r.saved > 0 ? `${name} 일부만 수집(새 기사 ${r.saved}건)` : `${name} 실패`;
    if (r.mode === "sample") return `${name} 키 없음`;
    const translated = r.translated ? `·번역 ${r.translated}` : "";
    return `${name} 새 기사 ${r.saved}건${translated}`;
  });
  const failed = results.filter((r) => r.error || r.translateError);
  const detail = failed.map((r) => `${LABEL[r.source] ?? r.source}: ${friendlyError(r.error ?? r.translateError ?? "")}`).join(" / ");

  return {
    ok: failed.length === 0,
    message: `수집 완료 — ${parts.join(", ")}${detail ? ` (${detail})` : ""}`,
  };
}
