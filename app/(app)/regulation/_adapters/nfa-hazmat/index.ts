// C. 소방청_국가 위험물 정보 어댑터 고르기.
// REGULATION_DATA_GO_KR_KEY가 있으면 실제 API, 없으면 샘플 구현을 쓴다.

import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { NfaHazmatAdapter } from "./types";

export type { HazmatLookup, HazmatMaterial, NfaHazmatAdapter } from "./types";

export function getNfaHazmatAdapter(): NfaHazmatAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
