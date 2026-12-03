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
import { OVERSEAS_SKIP_HOURS, runNewsCollection } from "./run-collection";

const COOLDOWN_MINUTES = 10;

export type CollectNowResult = { ok: boolean; message: string };

const LABEL: Record<string, string> = {
  "news-naver": "국내",
  // 네이버를 끄면 NewsData 가 국내·해외·중국 기사를 모두 받는다
  "news-newsdata": NAVER_ENABLED ? "해외" : "NewsData(국내·해외·중국)",
  "news-kotra": "KOTRA",
  "news-gov": "정부 보도자료",
  "news-finlight": "finlight(국내 경제지)",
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
    return { ok: false, message: "수집 기록을 확인하지 못해 수집하지 않았습니다. 잠시 뒤 다시 눌러 주세요." };
  }
  if (wait > 0) {
    return {
      ok: false,
      message: `무료 사용량을 아끼려고 수집은 ${COOLDOWN_MINUTES}분에 한 번만 할 수 있습니다. 약 ${wait}분 뒤에 다시 눌러 주세요. (지금 보이는 기사는 마지막으로 수집한 것입니다)`,
    };
  }

  // 해외(NewsData)는 최근 6시간 안에 받았으면 건너뛴다 (하루 무료 사용량 아끼기)
  const results = await runNewsCollection(`지금 수집 버튼 · ${user.email}`, { skipRecentOverseas: true });
  const parts = results.map((r) => {
    const name = LABEL[r.source] ?? r.source;
    if (r.skipped) {
      const t = r.translated ? `, 밀린 제목 번역 ${r.translated}건` : "";
      return `${name}는 ${OVERSEAS_SKIP_HOURS}시간 안에 받아 두어 건너뜀 (무료 사용량 아끼기${t})`;
    }
    if (r.error) return r.saved > 0 ? `${name} 일부만 수집(새 기사 ${r.saved}건)` : `${name} 실패`;
    if (r.mode === "sample") return `${name} 키 없음`;
    const translated = r.translated ? `·번역 ${r.translated}` : "";
    // 0건은 실패가 아니라 "지난 수집 뒤 새로 나온 기사가 없음"이라 그렇게 적는다 (이미 받은 기사는 다시 저장하지 않는다)
    if (r.saved === 0) return `${name} 새 기사 없음(이미 받은 기사뿐)`;
    return `${name} 새 기사 ${r.saved}건${translated}`;
  });
  const failed = results.filter((r) => r.error || r.translateError);
  const detail = failed.map((r) => `${LABEL[r.source] ?? r.source}: ${friendlyError(r.error ?? r.translateError ?? "")}`).join(" / ");

  return {
    ok: failed.length === 0,
    message: `수집 완료 — ${parts.join(", ")}${detail ? ` (${detail})` : ""}`,
  };
}
