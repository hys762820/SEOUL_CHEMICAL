// 이 파일은 뉴스 예약 실행(cron) 요청 처리 역할을 한다.
// Vercel Schedules 가 매일 오전 7시·오후 1시(서울)에 /api/cron/collect-news 를 부르면, 그 주소의 route.ts 가 이 함수를 그대로 부른다.
// (route.ts 는 공용 위치 app/api/cron/collect-news/ 에 있다. 2026-12-04 병합 담당자 허락을 받아 뉴스 담당이 추가했다.)
//   1) Authorization 헤더가 "Bearer <CRON_SECRET>" 과 같은지 확인한다. 틀리면 401.
//   2) 뉴스 수집을 한 번 돌리고, 출처별 결과를 JSON 으로 돌려준다.

import { isCronRequest } from "@/lib/shared/cron-auth";
import { runNewsCollection } from "./run-collection";

export async function handleCollectNewsCron(request: Request): Promise<Response> {
  if (!isCronRequest(request)) {
    return Response.json({ error: "인증 실패: CRON_SECRET 이 맞지 않습니다." }, { status: 401 });
  }

  const results = await runNewsCollection();
  const ok = results.every((r) => !r.error);

  // 하나라도 실패하면 500 으로 돌려주어 Vercel 실행 기록에서 실패로 보이게 한다. (자세한 내용은 collection_runs 표)
  return Response.json({ ok, results }, { status: ok ? 200 : 500 });
}
