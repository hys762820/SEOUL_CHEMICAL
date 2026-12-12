// 인도 표준국(BIS) 의무 인증 제품 표·시행 예정 QCO 표 어댑터 고르기(2026-12-09, 86단계).
// 인증키가 필요 없는 공개 주소라 기본은 실제 구현이다. 시험(--sample)이면 샘플 구현을 쓴다(사이트에 요청하지 않음).

import { createInBisReal } from "./real";
import { createInBisSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export function getInBisAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createInBisSample() : createInBisReal();
}
