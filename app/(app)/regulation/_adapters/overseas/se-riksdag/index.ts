// 스웨덴 의회 공개데이터 법령집(SFS) 검색 어댑터 고르기.
// 인증키가 필요 없는 공개 주소라 기본은 실제 구현이다. 시험(--sample)이면 샘플 구현을 쓴다(사이트에 요청하지 않음).

import { createSeRiksdagReal } from "./real";
import { createSeRiksdagSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export function getSeRiksdagAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createSeRiksdagSample() : createSeRiksdagReal();
}
