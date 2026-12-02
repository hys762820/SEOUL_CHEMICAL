// 중국 국무원 최신 정책 목록 어댑터 고르기.
// 인증키가 필요 없는 공개 주소라 기본은 실제 구현이다. 시험(--sample)이면 샘플 구현을 쓴다(사이트에 요청하지 않음).

import { createCnGovReal } from "./real";
import { createCnGovSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export function getCnGovAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createCnGovSample() : createCnGovReal();
}
