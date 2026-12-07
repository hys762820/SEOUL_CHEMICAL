// 저장된 거래처에 없는 번호의 후보를 외부 서비스에서 찾는다.
// 시간이 걸릴 수 있어 서버 액션이 아닌 라우트로 둔다. (서버 액션은 한 번에 하나씩 처리되어 검색과 저장이 밀린다.)

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { getPhoneLookup } from "../_adapters/phone-lookup";
import { isFullPhone, phoneDigits } from "../_lib/format";

export async function POST(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const digits = phoneDigits(String((body as { phone?: unknown } | null)?.phone ?? "")).slice(0, 20);
  const lookup = getPhoneLookup();
  // 끝까지 입력한 번호만 외부로 보낸다.
  if (!isFullPhone(digits)) return NextResponse.json({ candidates: [], isSample: lookup.isSample });

  try {
    const candidates = (await lookup.find(digits)).slice(0, 5);
    return NextResponse.json({ candidates, isSample: lookup.isSample });
  } catch (error) {
    console.error("[quote] 번호 조회 실패:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "거래처명을 찾지 못했습니다." }, { status: 502 });
  }
}
