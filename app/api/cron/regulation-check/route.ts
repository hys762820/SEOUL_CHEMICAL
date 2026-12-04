// 예약 실행: 규제 변경 확인 (하루 한 번, vercel.json의 schedules "regulation-check")
// CRON_SECRET으로 확인한 요청만 받는다. 실행 파일(app/(app)/regulation/_lib/run-regulation-check.mjs)과 같은 함수를 쓴다:
// 새로 조회 → DB와 비교·저장 → 바뀐 게 있으면 알림 메일(지금은 모의 발송) → collection_runs 기록.

import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/shared/cron-auth";
import { runRegulationCheck } from "@/app/(app)/regulation/_lib/run-check";

// 외부 API를 170번쯤 부르고(호출 사이 0.3초, 일시 오류면 2초 쉬고 다시 시도) DB에 저장하므로 1~2분 걸린다.
// 넉넉하게 5분으로 둔다. (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  }

  try {
    const result = await runRegulationCheck({ notify: true, log: (line) => console.log(`[regulation-check] ${line}`) });
    // 결과에는 건수와 발송 방식만 담는다. 키, DB 주소 같은 비밀 값은 넣지 않는다.
    return NextResponse.json({
      ok: result.failedSources.length === 0,
      mode: result.mode,
      lookups: result.lookups,
      retries: result.retries,
      failedSources: result.failedSources,
      baseline: result.tables.filter((t) => t.firstRun).map((t) => ({ table: t.table, saved: t.baselineSaved })),
      changes: result.changes,
      law: result.law,
      dbWritten: result.dbWritten,
      notification: result.notification,
    });
  } catch (e) {
    // 실패 내용은 collection_runs와 서버 로그에 남는다. 응답에는 짧은 메시지만 준다.
    console.error("[regulation-check] 실패:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "규제 변경 확인에 실패했습니다. collection_runs를 확인하세요." }, { status: 500 });
  }
}
