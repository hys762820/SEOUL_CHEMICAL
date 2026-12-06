// 통관포털 이용약관 제15·16조: 회사 사용은 관세청 사전 승낙 필요 → 쓰지 않음(2026-12-05, 40단계). 지우지 않고 어디서도 부르지 않는다.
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
