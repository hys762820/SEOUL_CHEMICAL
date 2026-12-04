// 샘플 구현: 사이트에 요청하지 않는다(시험·--sample 실행용). 이름을 지어내지 않도록 모든 CAS 를 "못 찾음"(항목 0개)으로 돌려준다.

import type { WikidataAdapter, WikidataEntity } from "./types";

export function createWikidataSample(): WikidataAdapter {
  return {
    source: "sample",
    calls: 0,
    async findByCas(): Promise<string[]> {
      return [];
    },
    async getEntities(): Promise<WikidataEntity[]> {
      return [];
    },
  };
}
