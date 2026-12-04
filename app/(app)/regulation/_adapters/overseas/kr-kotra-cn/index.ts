// KOTRA 중국 글로벌 이슈 모니터링 어댑터 고르기.
// REGULATION_DATA_GO_KR_KEY 가 있으면 실제 API, 없거나 시험(--sample)이면 샘플 구현(요청하지 않음).

import { createKrKotraCnReal } from "./real";
import { createKrKotraCnSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { KOTRA_DOC_TYPE } from "./types";

export function getKrKotraCnAdapter(useSample = false): OverseasSiteAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return useSample || !key ? createKrKotraCnSample() : createKrKotraCnReal(key);
}
