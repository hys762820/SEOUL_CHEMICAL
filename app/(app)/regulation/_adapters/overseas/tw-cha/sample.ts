// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면 글자를 돌려준다(시험·dry-run 용). 같은 parse 를 거친다.

import { isChaDetail, parseChaDetail, parseChaNews, parseFoodRiskList, parseLawResult, parseOaoutList } from "./parse";
import type { TwChaAdapter } from "./types";

export function createTwChaSample(data: {
  rules?: string;
  drafts?: Record<number, string>;
  toxic?: string;
  concern?: string;
  details?: Record<string, string>;
  foodRisk?: string;
  lawSearch?: string;
}): TwChaAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async rules() {
      calls += 1;
      return (data.rules && parseOaoutList(data.rules)) || [];
    },
    async drafts(page) {
      calls += 1;
      const h = data.drafts?.[page];
      return (h && parseOaoutList(h)) || [];
    },
    async news(kind) {
      calls += 1;
      const h = kind === "toxic" ? data.toxic : data.concern;
      return (h && parseChaNews(h)) || [];
    },
    async detail(url) {
      if (!isChaDetail(url)) return null;
      calls += 1;
      const h = data.details?.[url];
      return h ? parseChaDetail(h) : null;
    },
    async foodRisk() {
      calls += 1;
      return (data.foodRisk && parseFoodRiskList(data.foodRisk)) || [];
    },
    async lawSearch() {
      calls += 3;
      return (data.lawSearch && parseLawResult(data.lawSearch)) || [];
    },
  };
}
