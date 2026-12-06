// 샘플 구현: 사이트에 요청하지 않는다(--sample 시험용). 291816 × CN 에만 "(샘플)" 반덤핑 한 줄, CELEX 확인은 늘 없음.

import type { EuMeasure, OverseasSiteAdapter } from "./types";

export function createEuA2mSample(): OverseasSiteAdapter {
  return {
    source: "eu-a2m",
    mode: "sample",
    async measuresLastUpdate() {
      return "sample";
    },
    async fetchMeasures(_client, hs6, origin): Promise<EuMeasure[]> {
      if (hs6 !== "291816" || origin !== "CN") return [];
      return [
        {
          hs6,
          origin,
          measureType: "552",
          measureName: "Definitive anti-dumping duty",
          measureOrigin: "China",
          goodsDesc: "(샘플)",
          regulationId: "R2307520",
          rate: "53.20%",
          companyRates: "5.60%~27.10%",
          companyCount: 2,
          startOn: "2023-04-14",
          endOn: null,
        },
      ];
    },
    async checkCelex(_client, celexList) {
      return { found: new Set<string>(), missing: [], unknown: celexList.map((c) => `${c}: 샘플(확인하지 않음)`) };
    },
  };
}
