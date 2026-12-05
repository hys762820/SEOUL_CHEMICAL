// D. 샘플 구현: 키가 없을 때 쓰는 가짜 응답. 과망간산칼륨(7722-64-7) 1개만 분류가 있고, 나머지 CAS 는 분류 없는 물질 1줄.

import { assertCas } from "../data-go-kr/common";
import type { GhsLookup, KecoGhsAdapter } from "./types";

const SAMPLE_CAS = "7722-64-7";

export function createSampleAdapter(): KecoGhsAdapter {
  return {
    source: "sample",
    async lookupByCas(cas: string): Promise<GhsLookup> {
      assertCas(cas);
      if (cas !== SAMPLE_CAS) {
        return {
          found: true,
          raw: [],
          substances: [{ substanceId: "샘플", casNo: cas, nameKor: "", nameEng: "", signalWord: "", mFactor: "", pictograms: [], hazards: [] }],
        };
      }
      return {
        found: true,
        raw: [],
        substances: [
          {
            substanceId: "샘플",
            casNo: SAMPLE_CAS,
            nameKor: "샘플",
            nameEng: "Sample",
            signalWord: "위험",
            mFactor: "",
            pictograms: ["GHS03", "GHS05"],
            hazards: [
              { item: "산화성 고체", hCode: "H272", grade: "2" },
              { item: "피부 부식성/자극성", hCode: "H314", grade: "1A" },
            ],
          },
        ],
      };
    },
  };
}
