// B. 안전보건공단_물질안전보건자료(MSDS) 어댑터 고르기.
// REGULATION_DATA_GO_KR_KEY가 있으면 실제 API, 없으면 샘플 구현을 쓴다.

import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { KoshaMsdsAdapter } from "./types";

export type { KoshaMsdsAdapter, MsdsChemical, MsdsItem, MsdsLookup, MsdsNameHit } from "./types";

export function getKoshaMsdsAdapter(): KoshaMsdsAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
