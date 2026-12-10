// 요약 카드 4개의 숫자(2026-12-11, 109단계). 규제 화면 맨 위 카드(summary-cards.tsx)와 홈 화면 값(public.ts getRegulationSummary)이
// 같은 함수를 써서 두 곳 숫자가 다시 어긋나지 않게 한다. 카드 이름·누르면 갈 곳은 view.ts SCREEN_CARD_LINKS 하나.
// 위험물·유해화학물질 지정·HS 코드 변경 카드는 국내 변경 안의 일부(같은 줄이 두 카드에 같이 세어진다, 51단계) → 바뀐 건수 합계는 국내 변경 + 새 해외 문서.

import type { Summary } from "./screen-data";

export type ScreenCardKey = "domestic" | "hazmat" | "hs" | "overseas";

/** 카드 하나의 숫자(최근 7일). overseasCount = overseas-screen.ts loadOverseasSummary 의 count */
export function screenCardCount(key: ScreenCardKey, summary: Pick<Summary, "domestic" | "hazmat" | "hs">, overseasCount: number): number {
  if (key === "domestic") return summary.domestic.count;
  if (key === "hazmat") return summary.hazmat.count;
  if (key === "hs") return summary.hs.count;
  return overseasCount;
}

/** 바뀐 건수 합계(겹치지 않게): 국내 변경 + 새 해외 문서. 지정·HS 카드는 국내 변경에 이미 들어 있어 더하지 않는다 */
export const changedTotal = (summary: Pick<Summary, "domestic">, overseasCount: number) => summary.domestic.count + overseasCount;
