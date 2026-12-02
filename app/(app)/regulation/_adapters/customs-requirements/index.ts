// 세관장확인대상 물품 어댑터 고르기.
// REGULATION_DATA_GO_KR_KEY가 있으면 실제 API, 없으면 샘플 구현을 쓴다.

import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { CustomsRequirementsAdapter } from "./types";

export type {
  CustomsRequirement,
  CustomsRequirementsAdapter,
  CustomsRequirementsSource,
} from "./types";
export { maskedRequestUrl } from "./real";

export function getCustomsRequirementsAdapter(): CustomsRequirementsAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
