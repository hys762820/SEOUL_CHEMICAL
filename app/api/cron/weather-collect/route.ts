import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/shared/cron-auth";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { loadSettings, syncAlerts } from "@/lib/weather/server/data";
import { loadForecast } from "@/lib/weather/server/forecast";
import { dispatchDue } from "@/lib/weather/server/jobs";

// 예약 실행 (Vercel Schedules, 15분마다 · 서울 시간). CRON_SECRET으로 확인한다.
// 1) 새 단기예보(발표 10분 뒤부터)·중기예보·대설 특보가 있으면 받아 저장 → 내부 알림 저장
// 2) 예약 시각이 된 '승인된' 발송 건만 보낸다(기본 모의 발송)
// 기상청 호출 기록은 kma-vilage · kma-mid · kma-wrn, 이 실행 전체는 weather-collect 로 collection_runs에 남는다.
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  const started = new Date();
  try {
    const { forecast } = await loadForecast({ sample: false, allowFetch: true, now: started });
    const alerts = await syncAlerts(forecast, await loadSettings(), started);
    const sent = await dispatchDue();
    const note = `예보 ${forecast.issuedLabel}${forecast.source === "sample" ? " (샘플)" : ""} · 알림 ${alerts.length} · 예약 발송 ${sent}${forecast.error ? " · " + forecast.error : ""}`;
    await recordCollectionRun({ source: "weather-collect", startedAt: started, success: !forecast.error, error: forecast.error ?? undefined, itemCount: alerts.length, note });
    return NextResponse.json({ ok: true, note });
  } catch (e) {
    await recordCollectionRun({ source: "weather-collect", startedAt: started, success: false, error: (e as Error).message });
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
