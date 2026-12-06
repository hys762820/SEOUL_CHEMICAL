// EU 수입 조치(Access2Markets) 어댑터 고르기. 키가 필요 없는 공개 주소라 기본은 실제 구현, 시험(--sample)이면 샘플.

import { createEuA2mReal } from "./real";
import { createEuA2mSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { A2M_DEST, a2mDate, pickMeasures, rateRange } from "./real";

export function getEuA2mAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createEuA2mSample() : createEuA2mReal();
}
