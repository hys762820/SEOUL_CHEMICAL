// 샘플 구현: 사이트에 요청하지 않고 "(샘플)" 고시 하나를 돌려준다(--sample 시험용).

import type { OverseasDoc, OverseasSiteAdapter } from "./types";

export function createInEgazetteSample(): OverseasSiteAdapter {
  return {
    source: "in-egazette",
    mode: "sample",
    async listRecent(): Promise<OverseasDoc[]> {
      return [
        {
          docKey: "CG-DL-E-00000000-000000",
          title: "(샘플) Final Finding of Soda Ash safeguard",
          docType: "CG-DL-E-00000000-000000 · Extra Ordinary",
          issuer: "Ministry of Commerce and Industry · Directorate General of Trade Remedies",
          publishedOn: "2026-11-30",
          effectiveOn: null,
          url: "https://egazette.gov.in/",
        },
      ];
    },
  };
}
