// 예약 실행: 해외 규제 확인 (하루 한 번, vercel.json의 schedules "regulation-overseas")
// CRON_SECRET으로 확인한 요청만 받는다. 실행 파일(app/(app)/regulation/_lib/run-overseas-check.mjs)과 같은 함수를 쓴다:
// 해외 9곳에서 품목 관련 문서 찾기 → regulation_overseas_docs 와 비교·저장 → 사이트마다 collection_runs 기록(실패해도 기록).
// 한국 쪽 규제 변경 확인(/api/cron/regulation-check)과 따로 돈다. 해외가 실패해도 한국 비교에는 영향이 없다.

import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/shared/cron-auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadItemList } from "@/app/(app)/regulation/_lib/item-list";
import { runOverseasCheck } from "@/app/(app)/regulation/_lib/overseas-check";

// 9곳을 동시에 묻고 한 사이트 안에서는 사이트 규칙(간격 1~10초, 영국 5초·호주 10초·오스트리아 2초)을 지켜 차례로 묻는다.
// 매일 실행은 최근 30일만 다시 본다. 가장 긴 영국 약 140초, 새 문서 제목 번역까지 약 150~170초(2026-12-03 예상). 다시 시도가 겹쳐도 되게 5분으로 둔다. (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  }

  try {
    const db = createSupabaseAdminClient();
    const items = await loadItemList(db); // 기본 28종 + 추가 품목(regulation_custom_items, 켜진 것)
    const result = await runOverseasCheck({
      dryRun: false,
      sample: false,
      db,
      items,
      log: (line) => console.log(`[regulation-overseas] ${line}`),
    });
    // 결과에는 건수만 담는다. 오류 원문·주소·비밀 값은 넣지 않는다(오류 내용은 collection_runs 에 남는다).
    const failed = result.runs.filter((r) => r.errors.length > 0).map((r) => r.site.source);
    return NextResponse.json({
      ok: failed.length === 0,
      seconds: result.seconds,
      failedSites: failed,
      sites: result.runs.map((r) => ({
        source: r.site.source,
        calls: r.calls,
        retries: r.retries,
        seconds: r.seconds,
        found: r.found.length,
        newDocs: r.newDocs ? r.newDocs.length : null,
        skipped: r.skippedReason || null, // 현지 시간 때문에 건너뛴 사이트(매일 실행에서는 보통 없음)
        saved: r.saved,
        errors: r.errors.length,
      })),
    });
  } catch (e) {
    console.error("[regulation-overseas] 실패:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "해외 규제 확인에 실패했습니다. collection_runs를 확인하세요." }, { status: 500 });
  }
}
