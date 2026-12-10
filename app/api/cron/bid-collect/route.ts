// 예약 실행: 입찰 수집 (vercel.json 의 schedules "bid-collect", 1시간마다 매시 정각 · 서울 시간)
// CRON_SECRET 으로 확인한 요청만 받는다. 입찰 화면의 [지금 수집]과 같은 함수(collectBids)를 쓴다:
// 공고, 개찰 결과, 낙찰자 확정, 품목별 수량, 참가 제한, 기초금액, AI 조건 요약, 업체 분석 집계.
// 기록(collection_runs, 출처 'g2b-bids')과 조달청 호출 수('자동 수집')는 collectBids 가 남긴다.
// (2026-12-10 병합 담당자 승인을 받아 입찰 담당이 추가함)

import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/shared/cron-auth";
import { runScheduledCollect } from "@/app/(app)/bid/_lib/scheduled";

// AI 요약(한 번에 최대 10건)과 업체 분석(20초)까지 하므로 넉넉하게 5분으로 둔다. (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "권한이 없습니다." }, { status: 401 });
  const summary = await runScheduledCollect();
  return NextResponse.json({ ok: summary.ok, message: summary.message }, { status: summary.ok ? 200 : 500 });
}
