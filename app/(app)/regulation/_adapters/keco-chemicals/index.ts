// A. 한국환경공단_화학물질 정보 어댑터 고르기.
// REGULATION_DATA_GO_KR_KEY가 있으면 실제 API, 없으면 샘플 구현을 쓴다.

import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { KecoChemicalsAdapter } from "./types";

export type { KecoChemicalsAdapter, KecoClassification, KecoLookup, KecoNameHit, KecoSubstance } from "./types";

export function getKecoChemicalsAdapter(): KecoChemicalsAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
