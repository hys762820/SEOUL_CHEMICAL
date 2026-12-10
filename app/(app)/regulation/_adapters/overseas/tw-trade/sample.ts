// 샘플 구현: 사이트에 요청하지 않고 받아 둔 글자를 돌려준다(시험·dry-run 용). 같은 parse 를 거치므로 公示送達은 여기서도 버려진다.

import { parseDetail, parseListJson, parseRss } from "./parse";
import type { TwTradeAdapter } from "./types";

export function createTwTradeSample(data: {
  rss: string;
  /** 쪽 번호 → 목록 데이터 JSON 글자 */
  lists?: Record<number, string>;
  /** 상세 주소(또는 pid) → HTML */
  details?: Record<string, string>;
  /** 첨부 주소 → CCC 번호(Error 면 받기 실패로 던짐) */
  tables?: Record<string, string[] | Error>;
}): TwTradeAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async rss() {
      calls += 1;
      const r = parseRss(data.rss);
      if (!r) throw new Error("시험 RSS 모양이 아님");
      return r;
    },
    async list(_from, _to, page) {
      calls += 1;
      const j = data.lists?.[page];
      return (j && parseListJson(j)) || { count: 0, rows: [] };
    },
    async detail(url) {
      calls += 1;
      const h = data.details?.[url] ?? data.details?.[new URL(url).searchParams.get("pid") ?? ""];
      return h ? parseDetail(h) : null;
    },
    async tableCodes(url) {
      calls += 1;
      const t = data.tables?.[url];
      if (t instanceof Error) throw t;
      return t ?? [];
    },
  };
}
