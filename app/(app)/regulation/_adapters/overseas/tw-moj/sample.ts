// 샘플 구현: 사이트에 요청하지 않고 "(샘플)" 법령 하나를 돌려준다(--sample 시험용).

import type { OverseasSiteAdapter, WatchedLaw } from "./types";

export function createTwMojSample(): OverseasSiteAdapter {
  return {
    source: "tw-moj",
    mode: "sample",
    async watchLaws(): Promise<WatchedLaw[]> {
      return [{ lawId: "sample-1", title: "(샘플) 危害性化學品標示及通識規則", url: "https://law.moj.gov.tw/", lastAmendedOn: "2026-11-30", text: "" }];
    },
  };
}
