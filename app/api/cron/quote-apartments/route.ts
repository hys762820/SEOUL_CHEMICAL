// 예약 실행: 아파트 공공자료 다시 받기 (vercel.json의 schedules "quote-apartments", 15분마다 · 서울 시간)
// CRON_SECRET으로 확인한 요청만 받는다. 견적 화면의 [다시 받기]와 같은 함수(syncApartments)를 쓴다.
// - 30일이 지난 자료만 받는다. 받을 것이 없으면 바로 끝난다.
// - 공공데이터포털이 1초에 1곳쯤만 허용해서 한 번에 다 못 받는다(전국 약 6시간). 한 번에 4분씩 일하고 남은 것은 다음 실행이 이어 받는다.
// - 기록(collection_runs, 출처 'quote-apartments')은 syncApartments 가 남긴다.

import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/shared/cron-auth";
import { syncApartments } from "@/app/(app)/quote/_lib/apartments";

// 4분 일하고 저장·기록할 여유를 둔다. (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 300;
const BUDGET_MS = 240_000;

export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  }

  const r = await syncApartments(undefined, BUDGET_MS);
  // 포털이 잠시 막은 것(blocked)은 다음 실행이 이어 받으므로 실패로 보지 않는다
  return NextResponse.json(
    { ok: r.ok, done: r.done, more: r.more, blocked: r.blocked, total: r.total, fetched: r.fetched, message: r.message },
    { status: r.ok || r.blocked ? 200 : 500 },
  );
}
