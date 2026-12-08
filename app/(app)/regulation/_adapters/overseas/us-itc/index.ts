// 미국 무역위원회 조사(IDS) 어댑터 고르기. 키가 필요 없는 공개 파일이라 기본은 실제 구현, 시험(--sample)이면 샘플.

import { createUsItcReal } from "./real";
import { createUsItcSample } from "./sample";
import type { OverseasSiteAdapter } from "./types";

export { ITC_FILE_URL, itcCaseUrl } from "./real";

export function getUsItcAdapter(useSample = false): OverseasSiteAdapter {
  return useSample ? createUsItcSample() : createUsItcReal();
}
