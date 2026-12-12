"use server";

// 이 파일은 뉴스 화면의 "지금 수집" 버튼이 부르는 서버 동작 역할을 한다.
// 로그인과 허용 목록을 먼저 확인한 뒤, 매일 아침 예약 실행과 똑같은 수집을 한 번 돌린다.
// 무료 사용량(특히 NewsData 하루 200회)을 지키려고, 최근 10분 안에 뉴스 수집이 시작됐으면 다시 돌리지 않는다.
// 수집은 시작할 때 "news-start" 기록을 남기므로, 다른 직원이 누른 수집이나 아침 예약 실행이 도는 동안에도 막힌다.
// 기록을 읽지 못하면 수집하지 않는다(두 번 돌아 사용량을 낭비하지 않게).

import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { friendlyError } from "./messages";
import { NAVER_ENABLED } from "./keywords";
import { AI_SOURCE, HOME_RANK_SOURCE, OVERSEAS_SKIP_HOURS, runNewsCollection } from "./run-collection";

const COOLDOWN_MINUTES = 10;

/**
 * kind: 화면이 어떤 모양으로 보일지 (2026-12-12 뉴스 7)
 *   cooldown = 10분 제한이라 수집하지 않음(waitMinutes 분 뒤에 가능), done = 모두 잘 끝남, failed = 일부·전체 실패 또는 수집 못 함
 */
export type CollectNowResult = { ok: boolean; message: string; kind?: "cooldown" | "done" | "failed"; waitMinutes?: number };

const LABEL: Record<string, string> = {
  "news-naver": "국내",
  // 네이버를 끄면 NewsData 가 국내·해외·중국 기사를 모두 받는다
  "news-newsdata": NAVER_ENABLED ? "해외" : "NewsData(국내·해외·중국)",
  "news-kotra": "KOTRA",
  "news-gov": "정부 보도자료",
  "news-finlight": "finlight(국내 경제지)",
  "news-ai": "같은 기사 찾기(AI)",
  [HOME_RANK_SOURCE]: "홈 소식 순위(AI)",
};

/**
 * 최근 10분 안에 뉴스 수집 기록(collection_runs)이 있으면, 다시 누를 수 있을 때까지 남은 분을 돌려준다. 없으면 0.
 * 기록을 읽지 못하면 null (수집하지 않는다).
 */
async function minutesUntilAllowed(): Promise<number | null> {
  const supabase = createSupabaseAdminClient();
  const since = new Date(Date.now() - COOLDOWN_MINUTES * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("collection_runs")
    .select("started_at")
    .like("source", "news-%")
    .gte("started_at", since)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) return null;
  if (!data?.length) return 0;
  const allowedAt = new Date(data[0].started_at as string).getTime() + COOLDOWN_MINUTES * 60 * 1000;
  return Math.max(1, Math.ceil((allowedAt - Date.now()) / 60000));
}

export async function collectNewsNow(): Promise<CollectNowResult> {
  const user = await requireAllowedUser();

  const wait = await minutesUntilAllowed();
  if (wait === null) {
    return { ok: false, kind: "failed", message: "수집 기록을 확인하지 못해 수집하지 않았습니다. 잠시 뒤 다시 눌러 주세요." };
  }
  if (wait > 0) {
    return {
      ok: false,
      kind: "cooldown",
      waitMinutes: wait,
      message: `수집은 ${COOLDOWN_MINUTES}분에 한 번만 할 수 있습니다. 약 ${wait}분 뒤에 다시 눌러 주세요.`,
    };
  }

  // 해외(NewsData)는 최근 6시간 안에 받았으면 건너뛴다 (하루 무료 사용량 아끼기)
  const results = await runNewsCollection(`지금 수집 버튼 · ${user.email}`, { skipRecentOverseas: true });
  // 결과는 한 줄로 짧게 (2026-12-03 팀 의견: 출처별로 길게 늘어놓지 않기). 실패한 출처만 이유를 붙인다.
  // 새 기사 수에는 기사를 받는 출처만 센다. AI 결과(같은 기사 찾기 건수·홈 순위 건수)는 새 기사가 아니다
  // (2026-12-07 직원 입장 점검: 새 기사가 0건인데 홈 순위 15건이 더해져 "새 기사 15건"으로 보였다)
  const saved = results.filter((r) => r.source !== AI_SOURCE && r.source !== HOME_RANK_SOURCE).reduce((n, r) => n + r.saved, 0);
  const translated = results.reduce((n, r) => n + (r.translated ?? 0), 0);
  const skipped = results.find((r) => r.skipped);
  const failed = results.filter((r) => r.error || r.translateError);
  const detail = failed.map((r) => `${LABEL[r.source] ?? r.source}: ${friendlyError(r.error ?? r.translateError ?? "")}`).join(" / ");
  const head = saved > 0 ? `수집 완료 · 새 기사 ${saved}건${translated ? ` (제목 번역 ${translated}건)` : ""}` : "수집 완료 · 새로 나온 기사 없음";
  // 모두 잘 끝나면 오른쪽 아래 알림에 짧게 (2026-12-12 뉴스 7). 실패가 있으면 아래처럼 이유까지 팝업에
  if (failed.length === 0) {
    return { ok: true, kind: "done", message: `${saved > 0 ? `수집 완료 · 새 기사 ${saved}건` : "수집 완료 · 새로 나온 기사 없음"}${skipped ? " (NewsData 제외)" : ""}` };
  }
  const skipNote = skipped ? ` · NewsData는 ${OVERSEAS_SKIP_HOURS}시간마다 받아 이번엔 건너뜀` : "";

  return { ok: false, kind: "failed", message: `${head}${skipNote} · 일부 실패 — ${detail}` };
}
