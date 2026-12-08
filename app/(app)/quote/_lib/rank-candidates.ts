// 번호 조회 후보의 순서를 정한다(AI 를 부르지 않는 규칙, 비용 없음).
//   0) 공동주택 공공자료(K-apt) · 기업 공시(DART)에서 번호가 같은 단지 · 회사가 맨 앞
//   1) 지도(카카오 · 구글)에서 번호가 정확히 같은 곳이 AI 웹 검색 후보보다 앞
//   2) 지역번호와 주소의 도/광역시가 맞는 곳이 앞(02 → 서울, 031 → 경기 …)
//   3) 같은 곳(이름과 시/군/구가 같음)이 여러 서비스에 나오면 하나로 합치고, 두 곳에서 나왔으면 앞으로
//   4) 그다음 카카오 → 구글 → AI 순

import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { sidoOfAreaCode } from "../_adapters/place-phone/address";

/** 번호 조회에서 서비스마다 결과: 찾음 · 없음 · 키 없음 · 실패 · 부르지 않음 */
export type SourceState = "found" | "none" | "off" | "error" | "skipped";

const ORDER = { apt: 0, dart: 0, kakao: 1, google: 2, ai: 3 } as const;
const squash = (v: string) => v.replace(/\s|\(주\)|㈜|주식회사/g, "").toLowerCase();

export function rankCandidates(digits: string, list: PhoneCandidate[], limit = 5): PhoneCandidate[] {
  const area = sidoOfAreaCode(digits);
  const merged = new Map<string, { c: PhoneCandidate; seen: number }>();
  for (const c of list) {
    if (!c.name.trim()) continue;
    const key = `${squash(c.name)}|${squash(c.sigungu)}`;
    const had = merged.get(key);
    if (!had) merged.set(key, { c, seen: 1 });
    else {
      had.seen += 1;
      // 주소가 더 자세한 쪽을 남긴다
      if (!had.c.addressDetail && c.addressDetail) had.c = { ...c, source: had.c.source };
    }
  }
  const score = ({ c, seen }: { c: PhoneCandidate; seen: number }) =>
    (c.source === "apt" || c.source === "dart" ? 200 : 0) + (c.source && c.source !== "ai" ? 100 : 0) + (area && c.sido === area ? 20 : 0) + (seen > 1 ? 10 : 0) - ORDER[c.source ?? "ai"];
  return [...merged.values()]
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit)
    .map(({ c }) => c);
}
