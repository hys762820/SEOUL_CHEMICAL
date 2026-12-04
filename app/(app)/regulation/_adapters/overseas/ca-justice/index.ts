// 캐나다 법무부 법령(법령 묶음 감시) 어댑터 고르기. 키가 필요 없는 공개 주소라 기본은 실제 구현, 시험(--sample)이면 샘플.

import { createCaJusticeReal } from "./real";
import { createCaJusticeSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { CA_WATCH, caLawUrl } from "./real";

export function getCaJusticeAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createCaJusticeSample() : createCaJusticeReal();
}
