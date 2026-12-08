// KOTRA 글로벌 이슈 모니터링(중국·일본) 어댑터 고르기. 나라는 source 값 하나로 나눈다(types.ts KOTRA_SITES).
// REGULATION_DATA_GO_KR_KEY 가 있으면 실제 API, 없거나 시험(--sample)이면 샘플 구현(요청하지 않음).

import { createKotraReal } from "./real";
import { createKotraSample } from "./sample";
import type { KotraSource, OverseasSiteAdapter } from "./types";

export { KOTRA_DOC_TYPE, KOTRA_SOURCES, isKotraSource, type KotraSource } from "./types";

export function getKotraAdapter(source: KotraSource, useSample = false): OverseasSiteAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return useSample || !key ? createKotraSample(source) : createKotraReal(source, key);
}
