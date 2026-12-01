// A. 샘플 구현: 키가 없을 때 쓰는 가짜 응답. 과망간산칼륨(7722-64-7) 1개만 있다.
// 분류 이름 외의 칸은 "샘플"로 채운다.

import { assertCas } from "../data-go-kr/common";
import type { KecoChemicalsAdapter, KecoLookup, KecoNameHit } from "./types";

const SAMPLE_CAS = "7722-64-7";

export function createSampleAdapter(): KecoChemicalsAdapter {
  return {
    source: "sample",
    async searchByEnglishName(): Promise<KecoNameHit[]> {
      return []; // 샘플에는 이름 찾기 결과가 없다
    },
    async lookupByCas(cas: string): Promise<KecoLookup> {
      assertCas(cas);
      if (cas !== SAMPLE_CAS) return { found: false, substances: [], raw: [] };
      return {
        found: true,
        raw: [],
        substances: [
          {
            substanceId: "샘플",
            casNo: SAMPLE_CAS,
            keNo: "샘플",
            nameKor: "과망간산칼륨",
            nameEng: "Potassium permanganate",
            classifications: [
              { typeName: "사고대비물질", uniqueNo: "샘플", content: "샘플", exception: "", noticeDate: "샘플", noticeInfo: "샘플" },
              { typeName: "기존화학물질", uniqueNo: "샘플", content: "", exception: "", noticeDate: "샘플", noticeInfo: "샘플" },
            ],
          },
        ],
      };
    },
  };
}
