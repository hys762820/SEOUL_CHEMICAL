// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면 글자를 돌려준다(시험·dry-run 용). 같은 parse 를 거치므로 개인·회사 처분은 여기서도 버려진다.

import { parseAdIndex, parseCases, parseCurrent, parseList } from "./parse";
import type { TwCustomsAdapter } from "./types";

export function createTwCustomsSample(data: {
  adIndex: string;
  /** 표 주소(또는 cntId) → HTML */
  tables?: Record<string, string>;
  /** 업무 공고 쪽 번호 → HTML */
  notices?: Record<number, string>;
  /** 검색 단어 → HTML */
  search?: Record<string, string>;
  drafts?: string;
}): TwCustomsAdapter {
  let calls = 0;
  const table = (url: string) => data.tables?.[url] ?? data.tables?.[new URL(url).searchParams.get("cntId") ?? ""] ?? "";
  const empty = { rows: [], pages: 1, total: 0, oldestDate: null };
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async adIndex() {
      calls += 1;
      const r = parseAdIndex(data.adIndex);
      if (!r) throw new Error("시험 목차 모양이 아님");
      return r;
    },
    async current(url) {
      calls += 1;
      return parseCurrent(table(url));
    },
    async cases(url) {
      calls += 1;
      return parseCases(table(url));
    },
    async notices(page) {
      calls += 1;
      const h = data.notices?.[page];
      return h ? parseList(h) : empty;
    },
    async searchNotices(word) {
      calls += 1;
      const h = data.search?.[word];
      return h ? parseList(h) : empty;
    },
    async drafts() {
      calls += 1;
      return data.drafts ? parseList(data.drafts) : empty;
    },
  };
}
