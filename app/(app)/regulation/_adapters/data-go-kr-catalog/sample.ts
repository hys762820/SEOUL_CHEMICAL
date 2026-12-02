// 샘플 구현: 포털을 부르지 않고 고정된 값을 돌려준다(시험·샘플 실행용).

import type { CatalogAdapter, DatasetInfo } from "./types";

export function createSampleCatalogAdapter(modified = "2026-01-02"): CatalogAdapter {
  return {
    source: "sample",
    async getDataset(id: string): Promise<DatasetInfo> {
      return { id, name: "샘플", modified };
    },
  };
}
