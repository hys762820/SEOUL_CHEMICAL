// E. 샘플 구현: 키가 없을 때 쓰는 가짜 응답. UN 1490(샘플 값) 1개만 있다.

import type { ImdgLookup, MofImdgAdapter } from "./types";

const SAMPLE_UN = "1490";

export function createSampleAdapter(): MofImdgAdapter {
  return {
    source: "sample",
    async lookupByUn(unNo: string): Promise<ImdgLookup> {
      if (unNo !== SAMPLE_UN) return { found: false, rows: [], raw: [] };
      return {
        found: true,
        raw: [],
        rows: [
          {
            unNo: SAMPLE_UN,
            nameKor: "샘플",
            nameEng: "SAMPLE",
            classCode: "5.1",
            className: "5.1 - 산화성 물질(샘플)",
            subsidiary: "",
            packingGroup: "II",
            specialProvisions: "",
            ems: "F-H, S-Q",
            stowage: "적재방법 D.",
            segregation: "",
          },
        ],
      };
    },
  };
}
