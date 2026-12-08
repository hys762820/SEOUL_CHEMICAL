// 샘플 구현: 사이트에 요청하지 않는다(--sample 시험용). "(샘플)" 과망간산칼륨 조사 한 건.

import type { ItcFile, OverseasSiteAdapter } from "./types";

export function createUsItcSample(): OverseasSiteAdapter {
  return {
    source: "us-itc",
    mode: "sample",
    async casesLastModified() {
      return "sample";
    },
    async fetchCases(): Promise<ItcFile> {
      return {
        fileDate: "sample",
        total: 1,
        cases: [
          {
            investigationId: 1,
            caseId: 1,
            invNo: "731-TA-125",
            title: "(샘플) Potassium Permanganate from China; Inv. No. 731-TA-125 (Review 6)",
            countries: ["China"],
            phase: "Review",
            status: "Adequacy",
            startOn: "2026-11-02",
            voteOn: null,
            determinationOn: null,
            ordersSummary: "",
          },
        ],
      };
    },
  };
}
