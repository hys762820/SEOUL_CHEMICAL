// 영국 정부 안내(GOV.UK) 어댑터 고르기. 키가 필요 없는 공개 API 라 기본은 실제 구현, 시험(--sample)이면 샘플.

import { createUkGovukReal } from "./real";
import { createUkGovukSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { GOVUK_KEEP_FORMATS, GOVUK_TOPIC, govukKeep } from "./real";

export function getUkGovukAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createUkGovukSample() : createUkGovukReal();
}
