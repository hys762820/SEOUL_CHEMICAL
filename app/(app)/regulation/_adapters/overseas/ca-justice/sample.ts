// 샘플 구현: 사이트에 요청하지 않고 "(샘플)" 법령 하나를 돌려준다(--sample 시험용).

import type { OverseasSiteAdapter, WatchedLaw } from "./types";

export function createCaJusticeSample(): OverseasSiteAdapter {
  return {
    source: "ca-justice",
    mode: "sample",
    async watchLaws(): Promise<WatchedLaw[]> {
      return [{ lawId: "sample-1", title: "(샘플) Precursor Control Regulations", url: "https://laws-lois.justice.gc.ca/", lastAmendedOn: "2026-11-30", text: "Potassium permanganate 50 kg" }];
    },
  };
}
