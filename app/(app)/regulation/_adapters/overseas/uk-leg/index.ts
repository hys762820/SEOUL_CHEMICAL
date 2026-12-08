// 영국 legislation.gov.uk 하위법령 검색 피드 어댑터 고르기.
// 인증키가 필요 없는 공개 주소라 기본은 실제 구현이다. 시험(--sample)이면 샘플 구현을 쓴다(사이트에 요청하지 않음).

import { createUkLegReal } from "./real";
import { createUkLegSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export function getUkLegAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createUkLegSample() : createUkLegReal();
}
