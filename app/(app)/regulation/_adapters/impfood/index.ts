// 수입식품정보마루 어댑터 고르기. 키가 필요 없는 공개 화면이라 기본은 실제 구현, 시험이면 샘플.

import { createRealImpfoodAdapter } from "./real";
import { createSampleImpfoodAdapter } from "./sample";
import type { ImpfoodAdapter } from "./types";

export type { ImpfoodAdapter, ImpfoodBoard, ImpfoodDetail, ImpfoodListQuery, ImpfoodPost } from "./types";
export { ImpfoodStopError } from "./types";

export function getImpfoodAdapter(useSample = false): ImpfoodAdapter {
  return useSample ? createSampleImpfoodAdapter() : createRealImpfoodAdapter();
}
