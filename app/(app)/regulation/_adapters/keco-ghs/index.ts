// D. 한국환경공단_유독물GHS 정보 조회 서비스 어댑터 고르기.
// REGULATION_DATA_GO_KR_KEY가 있으면 실제 API, 없으면 샘플 구현을 쓴다.

import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { KecoGhsAdapter } from "./types";

export type { GhsHazard, GhsLookup, GhsSubstance, KecoGhsAdapter } from "./types";

export function getKecoGhsAdapter(): KecoGhsAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
