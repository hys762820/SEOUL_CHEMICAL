// 예약 실행: 뉴스 수집 (하루 두 번 오전 7시·오후 1시, vercel.json 의 schedules "collect-news")
// CRON_SECRET 으로 확인한 요청만 받는다. 실제 일은 뉴스 분야의 handleCollectNewsCron 이 한다:
// NewsData·정부 보도자료·KOTRA·finlight 받기 → 저장 → AI 판단·번역 → 같은 기사 찾기 → collection_runs 기록.
// (2026-12-04 병합 담당자 허락을 받아 뉴스 담당이 추가함)

import { handleCollectNewsCron } from "@/app/(app)/news/_lib/cron";

// 출처 여러 곳을 받고 제목 번역·AI 판단까지 하므로 넉넉하게 5분으로 둔다. (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 300;

export function GET(request: Request) {
  return handleCollectNewsCron(request);
}
