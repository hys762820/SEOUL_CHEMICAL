// C. 샘플 구현: 키가 없을 때 쓰는 가짜 응답. 과망간산칼륨(7722-64-7) 1개만 있다.

import { assertCas } from "../data-go-kr/common";
import type { HazmatLookup, NfaHazmatAdapter } from "./types";

const SAMPLE_CAS = "7722-64-7";

export function createSampleAdapter(): NfaHazmatAdapter {
  return {
    source: "sample",
    async lookupByCas(cas: string): Promise<HazmatLookup> {
      assertCas(cas);
      if (cas !== SAMPLE_CAS) return { found: false, material: null, raw: [] };
      return {
        found: true,
        raw: [],
        material: {
          casNo: SAMPLE_CAS,
          chemicalNo: "샘플",
          nameKor: "과망간산칼륨",
          nameEng: "Potassium permanganate",
          hazardClass: "샘플",
          unNo: "샘플",
        },
      };
    },
  };
}
