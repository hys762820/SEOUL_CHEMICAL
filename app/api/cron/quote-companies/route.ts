// 예약 실행: 기업 공시 자료(DART) 다시 받기 (vercel.json의 schedules "quote-companies", 15분마다 · 서울 시간)
// CRON_SECRET으로 확인한 요청만 받는다. 견적 화면의 [다시 받기]와 같은 함수(syncCompanies)를 쓴다.
// - 30일이 지난 자료만 받는다. 받을 것이 없으면 바로 끝난다.
// - 1초에 1곳쯤 받는다. OpenDART 는 하루 약 2만 번까지라, 한 번에 3분씩만 일해 하루 약 1만 7천 번 안으로 맞춘다.
// - 기록(collection_runs, 출처 'quote-companies')은 syncCompanies 가 남긴다.

import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/shared/cron-auth";
import { syncCompanies } from "@/app/(app)/quote/_lib/companies";

// 전체 고유번호 목록(zip)을 받는 실행도 있어 넉넉하게 둔다. (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 300;
const BUDGET_MS = 180_000;

export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  }

  const r = await syncCompanies(undefined, BUDGET_MS);
  // 잠시 응답이 없는 것(blocked)은 다음 실행이 이어 받으므로 실패로 보지 않는다
  return NextResponse.json(
    { ok: r.ok, done: r.done, more: r.more, blocked: r.blocked, total: r.total, fetched: r.fetched, message: r.message },
    { status: r.ok || r.blocked ? 200 : 500 },
  );
}
