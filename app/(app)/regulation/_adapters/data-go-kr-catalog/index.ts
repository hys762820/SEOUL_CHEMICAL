// 공공데이터포털 메타데이터 어댑터 고르기.
// 키가 필요 없는 공개 주소라 기본은 실제 구현이다. 규제 조회 전체가 샘플로 도는 경우(공공데이터포털 키 없음)에는
// 같이 샘플로 돌도록 useSample을 넘긴다.

import { createRealCatalogAdapter } from "./real";
import { createSampleCatalogAdapter } from "./sample";
import type { CatalogAdapter } from "./types";

export type { CatalogAdapter, DatasetInfo } from "./types";
export { HS_CODE_DATASET_ID, STD_NAME_DATASET_ID } from "./types";

export function getCatalogAdapter(useSample = false): CatalogAdapter {
  return useSample ? createSampleCatalogAdapter() : createRealCatalogAdapter();
}
