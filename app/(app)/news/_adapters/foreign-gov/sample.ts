// 이 파일은 해외 정부 발표의 "샘플 구현" 역할을 한다. 자동 테스트와 아직 수집 전인 화면에서 쓴다.
// 실제 기관 이름과 거르기 규칙(FOREIGN_GOV_FEEDS)을 그대로 쓰고, 글 제목과 주소만 지어낸 것이다.
// 걸러져야 할 글(연설, 철강 공고, 나라 소개 페이지)도 일부러 넣어 두었다.

import { seoulYmdDaysAgo } from "../../_lib/text";
import { FOREIGN_GOV_FEEDS } from "./real";
import type { ForeignGovAdapter } from "./types";

const SAMPLES: Record<string, { daysAgo: number; title: string; path?: string }[]> = {
  "미국 관보(상무부)": [
    { daysAgo: 0, title: "[Sample] Urea Ammonium Nitrate Solutions From Sample Country: Preliminary Results of Antidumping Duty Review" },
    { daysAgo: 1, title: "[Sample] Steel Plate From Sample Country: Final Results of Antidumping Duty Review" },
  ],
  "미국 무역대표부(USTR)": [
    { daysAgo: 1, title: "[Sample] USTR Proposes Section 301 Tariff Actions", path: "/press-releases/sample-1" },
    { daysAgo: 1, title: "[Sample] Sample Country", path: "/countries-regions/sample" },
  ],
  "EU 집행위원회": [
    { daysAgo: 0, title: "[Sample] Commission imposes anti-dumping duties on imports of sample chemicals" },
    { daysAgo: 0, title: "[Sample] Speech by a Commissioner at a forum" },
  ],
};

export const sampleForeignGov: ForeignGovAdapter = {
  mode: "sample",
  feeds: FOREIGN_GOV_FEEDS,
  async listLatest(feed) {
    return (SAMPLES[feed.publisher] ?? []).map((s, i) => {
      const ymd = seoulYmdDaysAgo(s.daysAgo);
      return {
        title: s.title,
        link: `https://sample-gov.example.com/${feed.country}${s.path ?? `/press-releases/${i}`}/${6001 + i}`,
        publisher: feed.publisher,
        country: feed.country,
        publishedAt: new Date(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}T10:00:00+09:00`).toISOString(),
      };
    });
  },
};
