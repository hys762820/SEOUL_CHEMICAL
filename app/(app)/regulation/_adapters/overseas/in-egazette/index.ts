// 인도 관보(egazette.gov.in) 어댑터 고르기. 키가 필요 없는 공개 화면이라 기본은 실제 구현, 시험(--sample)이면 샘플.

import { createInEgazetteReal } from "./real";
import { createInEgazetteSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { EGAZETTE_CA_EXPIRES } from "./certs";

export function getInEgazetteAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createInEgazetteSample() : createInEgazetteReal();
}
