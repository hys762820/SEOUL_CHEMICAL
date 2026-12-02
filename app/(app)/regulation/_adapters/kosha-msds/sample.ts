// B. 샘플 구현: 키가 없을 때 쓰는 가짜 응답. 과망간산칼륨(7722-64-7) 1개만 있다.
// 항목 이름 외의 칸은 "샘플"로 채운다.

import { assertCas } from "../data-go-kr/common";
import type { KoshaMsdsAdapter, MsdsLookup, MsdsNameHit } from "./types";

const SAMPLE_CAS = "7722-64-7";

export function createSampleAdapter(): KoshaMsdsAdapter {
  return {
    source: "sample",
    async searchByKoreanName(): Promise<MsdsNameHit[]> {
      return []; // 샘플에는 이름 찾기 결과가 없다
    },
    async lookupByCas(cas: string): Promise<MsdsLookup> {
      assertCas(cas);
      if (cas !== SAMPLE_CAS) return { found: false, chemicals: [], raw: [] };
      return {
        found: true,
        raw: [],
        chemicals: [
          {
            chemId: "샘플",
            casNo: SAMPLE_CAS,
            nameKor: "과망간산칼륨",
            unNo: "샘플",
            keNo: "샘플",
            enNo: "샘플",
            lastDate: "샘플",
            regulations: [
              { code: "O02", upCode: "O", level: 1, name: "산업안전보건법에 의한 규제", detail: "샘플" },
              { code: "O04", upCode: "O", level: 1, name: "화학물질관리법에 의한 규제", detail: "샘플" },
              { code: "O06", upCode: "O", level: 1, name: "위험물안전관리법에 의한 규제", detail: "샘플" },
            ],
            hazards: [
              { code: "B02", upCode: "B", level: 1, name: "유해성·위험성 분류", detail: "샘플" },
            ],
          },
        ],
      };
    },
  };
}
