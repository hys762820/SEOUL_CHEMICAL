// 기관 누리집 행정예고(식약처·농진청·관세청) 어댑터 고르기. 키가 필요 없는 공개 화면이라 기본은 실제 구현, 시험이면 샘플.

import { createRealAgencyNoticesAdapter } from "./real";
import { createSampleAgencyNoticesAdapter } from "./sample";
import type { AgencyNoticesAdapter } from "./types";

export type { AgencyCode, AgencyListQuery, AgencyNotice, AgencyNoticesAdapter } from "./types";
export { AgencyStopError } from "./types";

/** 기관 이름(화면·표의 소관부처 칸) */
export const AGENCY_FULL_NAME = { 식약처: "식품의약품안전처", 농진청: "농촌진흥청", 관세청: "관세청" } as const;

export function getAgencyNoticesAdapter(useSample = false): AgencyNoticesAdapter {
  return useSample ? createSampleAgencyNoticesAdapter() : createRealAgencyNoticesAdapter();
}
