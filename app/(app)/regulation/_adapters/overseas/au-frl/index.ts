// 호주 연방법령등록부 API 최근 법령 목록 어댑터 고르기.
// 인증키가 필요 없는 공개 주소라 기본은 실제 구현이다. 시험(--sample)이면 샘플 구현을 쓴다(사이트에 요청하지 않음).

import { createAuFrlReal } from "./real";
import { createAuFrlSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export function getAuFrlAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createAuFrlSample() : createAuFrlReal();
}
