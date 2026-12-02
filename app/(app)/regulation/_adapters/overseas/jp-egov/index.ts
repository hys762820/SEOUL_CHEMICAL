// 일본 e-Gov 법령검색 키워드 검색 API 어댑터 고르기.
// 인증키가 필요 없는 공개 주소라 기본은 실제 구현이다. 시험(--sample)이면 샘플 구현을 쓴다(사이트에 요청하지 않음).

import { createJpEgovReal } from "./real";
import { createJpEgovSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export function getJpEgovAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createJpEgovSample() : createJpEgovReal();
}
