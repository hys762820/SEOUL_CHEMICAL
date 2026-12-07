// 저장된 거래처에 없는 번호의 후보를 찾는다(2026-12-07: 아파트뿐 아니라 기업(B2B)도).
//   ① 공동주택 공공자료(quote_apartments, K-apt): 관리사무소 전화 · 팩스가 같은 단지. 있으면 지도 · AI 는 부르지 않는다
//   ② 지도: 카카오 로컬 · 구글 Places 를 함께 부른다(번호가 정확히 같은 곳만, 빠름)
//   ③ 지도에서 못 찾으면 AI 웹 검색(Claude, 느림)
//   ④ 후보 순서는 규칙으로 정한다(_lib/rank-candidates.ts)
// 결과는 저장하지 않고 화면에 후보로만 준다. 직원이 골라 접수를 저장할 때만 거래처로 등록된다.
// 시간이 걸릴 수 있어 서버 액션이 아닌 라우트로 둔다. (서버 액션은 한 번에 하나씩 처리되어 검색과 저장이 밀린다.)

import { NextResponse, type NextRequest } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { getPhoneLookup } from "../_adapters/phone-lookup";
import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { getPlacePhoneSearches } from "../_adapters/place-phone";
import { findApartmentsByPhone } from "../_lib/apartments";
import { isFullPhone, phoneDigits } from "../_lib/format";
import { rankCandidates, type SourceState } from "../_lib/rank-candidates";

export async function POST(request: NextRequest) {
  if (!(await getAllowedUser())) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const digits = phoneDigits(String((body as { phone?: unknown } | null)?.phone ?? "")).slice(0, 20);
  const ai = getPhoneLookup();
  const maps = getPlacePhoneSearches();
  const sources: { apt: SourceState; map: SourceState; ai: SourceState } = { apt: "none", map: maps.every((m) => m.isSample) ? "off" : "none", ai: ai.isSample ? "off" : "skipped" };
  // 끝까지 입력한 번호만 외부로 보낸다.
  if (!isFullPhone(digits)) return NextResponse.json({ candidates: [], isSample: ai.isSample && sources.map === "off", sources });

  // ① 공동주택 공공자료(우리 DB, 빠르고 무료). 찾으면 여기서 끝낸다
  try {
    const apartments = await findApartmentsByPhone(digits);
    if (apartments.length > 0) {
      sources.apt = "found";
      return NextResponse.json({ candidates: rankCandidates(digits, apartments), isSample: false, sources });
    }
  } catch (error) {
    console.error("[quote] 아파트 번호 찾기 실패:", error instanceof Error ? error.message : error);
    sources.apt = "error";
  }

  // ② 지도 서비스(키 있는 것만, 함께)
  const found: PhoneCandidate[] = [];
  const results = await Promise.allSettled(maps.filter((m) => !m.isSample).map((m) => m.find(digits)));
  for (const r of results) {
    if (r.status === "fulfilled") found.push(...r.value);
    else console.error("[quote] 지도 번호 조회 실패:", r.reason instanceof Error ? r.reason.message : r.reason);
  }
  if (found.length > 0) sources.map = "found";
  else if (results.length > 0 && results.every((r) => r.status === "rejected")) sources.map = "error";

  // ③ 지도에서 못 찾았을 때만 AI 웹 검색
  if (found.length === 0 && !ai.isSample) {
    try {
      const fromAi = (await ai.find(digits)).map((c) => ({ ...c, source: "ai" as const }));
      found.push(...fromAi);
      sources.ai = fromAi.length > 0 ? "found" : "none";
    } catch (error) {
      console.error("[quote] AI 번호 조회 실패:", error instanceof Error ? error.message : error);
      sources.ai = "error";
    }
  }

  if (found.length === 0 && sources.map === "error" && (sources.ai === "error" || sources.ai === "off")) {
    return NextResponse.json({ error: "거래처명을 찾지 못했습니다." }, { status: 502 });
  }
  return NextResponse.json({ candidates: rankCandidates(digits, found), isSample: ai.isSample && sources.map === "off", sources });
}
