// 예약 실행: 입찰 과거 자료 받기 (vercel.json 의 schedules "bid-backfill", 1시간마다 매시 35분 · 서울 시간)
// CRON_SECRET 으로 확인한 요청만 받는다. 단가 추세 화면의 [과거 자료 받기]와 같은 함수(runBackfillChunk)를 쓴다.
// - 한 번에 조달청 API 400회까지, 하루 상한 10,000회(그날 다른 입찰 호출도 함께 센다). 다 받았으면 바로 끝난다.
// - 공고·낙찰을 다 받은 뒤에는 낙찰 공고의 계약을 찾고, 최근 60일 계약 가운데 업체 이름이 빈 것을 채운다(한 번에 30회까지).
// - 기록은 collection_runs 의 출처 'g2b-bids-backfill', 'g2b-bids-suppliers' 로 남는다.
// (2026-12-10 병합 담당자 승인을 받아 입찰 담당이 추가함)

import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/shared/cron-auth";
import { runScheduledBackfill } from "@/app/(app)/bid/_lib/scheduled";

// (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 300;
/** 일을 새로 시작하지 않는 시각. 마지막 묶음과 기록 저장에 쓸 시간을 남긴다. */
const BUDGET_MS = 200_000;

export async function GET(request: Request) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  const summary = await runScheduledBackfill(BUDGET_MS);
  return NextResponse.json(summary, { status: summary.ok ? 200 : 500 });
}
