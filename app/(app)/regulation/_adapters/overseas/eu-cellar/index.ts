// EU 출판국 CELLAR(EU 관보 법령) 어댑터 고르기. 키가 필요 없는 공개 창구라 기본은 실제 구현, 시험(--sample)이면 샘플.

import { createEuCellarReal } from "./real";
import { createEuCellarSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { eurLexUrl } from "./real";

export function getEuCellarAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createEuCellarSample() : createEuCellarReal();
}
