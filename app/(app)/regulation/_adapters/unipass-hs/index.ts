// 관세청 UNI-PASS HS부호 조회(API018) 어댑터 고르기. (시험 중: _lib/try-unipass-hs.mjs 만 쓴다)
// REGULATION_UNIPASS_HS_KEY가 있으면 실제 API, 없으면 샘플 구현을 쓴다.

import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { UnipassHsAdapter } from "./types";

export type { HsSgnResult, HsSgnRow, UnipassHsAdapter } from "./types";

export function getUnipassHsAdapter(): UnipassHsAdapter {
  const key = process.env.REGULATION_UNIPASS_HS_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
