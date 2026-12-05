// 대만 法務部 全國法規資料庫(법령 묶음 감시) 어댑터 고르기. 키가 필요 없는 공개 화면이라 기본은 실제 구현, 시험(--sample)이면 샘플.

import { createTwMojReal } from "./real";
import { createTwMojSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { TW_WATCH, twLawUrl } from "./real";

export function getTwMojAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createTwMojSample() : createTwMojReal();
}
