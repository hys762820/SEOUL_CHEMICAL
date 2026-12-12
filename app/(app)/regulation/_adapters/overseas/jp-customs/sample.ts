// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면 글자를 돌려준다(시험·dry-run 용). 요청 수는 실제와 같게 센다.

import { parseChosa, parseKazei, parseNews, parseRulingDetail, parseRulingList, type RulingRow } from "./parse";
import type { CustomsAdapter } from "./types";

export function createCustomsSample(data: { news: string; kazei: string; chosa: string; rulingPages: string[]; details: Record<string, string> }): CustomsAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async news(today) {
      calls += 1;
      const r = parseNews(data.news, today);
      if (!r) throw new Error("시험 새 소식 화면이 없음");
      return r;
    },
    async duties() {
      calls += 2;
      return [...(parseKazei(data.kazei) ?? []), ...(parseChosa(data.chosa) ?? [])];
    },
    async rulings(_since, maxPages) {
      calls += 1;
      const rows: RulingRow[] = [];
      let total = 0;
      let pages = 0;
      for (const p of data.rulingPages.slice(0, maxPages)) {
        calls += 1;
        pages += 1;
        const r = parseRulingList(p);
        if (!r) break;
        total = r.total;
        rows.push(...r.rows);
      }
      return { total, rows, pages };
    },
    async rulingDetail(url) {
      calls += 1;
      const h = data.details[url] ?? data.details[`detail-${url.split("/").pop()}`]; // 주소 또는 받아 둔 파일 이름(real.ts onPage 이름)
      return h ? parseRulingDetail(h) : null;
    },
  };
}
