// 공동주택(아파트) 공공자료 받기. 부를 때마다 약 40초 일하고 받은 만큼과 남은 수를 돌려준다.
// 화면(_components/apartment-sync.tsx)이 남은 것이 없을 때까지 이어서 부른다.
// 오래 걸려서 서버 액션이 아닌 라우트로 둔다. 로그인과 허용 목록을 먼저 확인한다.

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { syncApartments } from "../../_lib/apartments";

// (Next.js 16 route segment config: maxDuration, 단위 초)
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  // ?gap=밀리초: 단지 하나에 쓰는 최소 시간(포털이 막으면 화면이 늘려서 다시 부른다)
  const gap = Number(request.nextUrl.searchParams.get("gap"));
  return NextResponse.json(await syncApartments(Number.isFinite(gap) && gap > 0 ? gap : undefined));
}
