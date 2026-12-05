// E. 해양수산부_위험물정보(IMDG) 어댑터 고르기.
// REGULATION_DATA_GO_KR_KEY가 있으면 실제 API, 없으면 샘플 구현을 쓴다.

import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { MofImdgAdapter } from "./types";

export type { ImdgLookup, ImdgRow, MofImdgAdapter } from "./types";

export function getMofImdgAdapter(): MofImdgAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
