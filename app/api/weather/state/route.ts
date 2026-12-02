import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { loadWeatherState } from "@/lib/weather/server/data";

// 열어 둔 기상알림 화면이 20초마다 부른다: 내부 알림(공동 확인 포함) · 발송 건 · 대상 조정 · 새 예보 발표 여부.
// 새 단기예보가 나왔으면(발표 10분 뒤부터) 서버가 기상청에서 받아 저장한 뒤 issuedAt이 바뀐다.
// 브라우저는 Supabase에 직접 접근하지 않는다(RLS 정책 없음 · 팀 규칙).
export const maxDuration = 60;

export async function GET() {
  const user = await getAllowedUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const sample = (await cookies()).get("wx-sample")?.value === "1";
  try {
    return NextResponse.json(await loadWeatherState({ sample }), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 503 });
  }
}
