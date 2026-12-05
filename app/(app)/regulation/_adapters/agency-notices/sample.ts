// 샘플 구현: 사이트에 요청하지 않는다(시험용). 식약처 가짜 예고 하나("(샘플)").

import type { AgencyNoticesAdapter } from "./types";

export function createSampleAgencyNoticesAdapter(): AgencyNoticesAdapter {
  return {
    source: "sample",
    calls: () => 0,
    async list(agency) {
      if (agency !== "식약처") return [];
      return [{ agency, seq: "S1", title: "(샘플) 식품첨가물의 기준 및 규격 일부개정고시(안)", department: "샘플", postedOn: null, endsOn: null, url: "https://www.mfds.go.kr/" }];
    },
    async mfdsDetail() {
      return { postedOn: "2026-11-30", endsOn: "2026-12-30", department: "샘플" };
    },
  };
}
