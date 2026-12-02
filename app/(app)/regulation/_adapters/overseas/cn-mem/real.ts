// 실제 구현: 중국 응급관리부 "通知公告" 목록(https://www.mem.gov.cn/gk/tzgg/). 검색은 없다.
// 쪽 주소: index.shtml, index_1.shtml, index_2.shtml … (2026-12-02 확인: 전체 25쪽, 872건, 1쪽 20건, 최신 순).
// 앞 PAGES 쪽만 읽는다(매일 실행이라 최근 것만 보면 된다). robots.txt 가 없다(404).
// 한 줄 모양: <a href="../zfxxgkpt/fdzdgknr/202611/t20261130_741166.shtml">제목<span>2026-11-30</span></a>

import { decodeHtml, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

const BASE = "https://www.mem.gov.cn/gk/tzgg/";
const PAGES = 3;
const ROW = /<a href="([^"]+\.shtml)">([^<]+)<span>(\d{4}-\d{2}-\d{2})<\/span><\/a>/g;

export function createCnMemReal(): OverseasSiteAdapter {
  return {
    source: "cn-mem",
    mode: "real",
    async listRecent(client: PoliteClient): Promise<OverseasDoc[]> {
      const out: OverseasDoc[] = [];
      for (let p = 0; p < PAGES; p++) {
        const res = await client.fetch(BASE + (p === 0 ? "index.shtml" : `index_${p}.shtml`));
        const html = await res.text();
        const before = out.length;
        for (const m of html.matchAll(ROW)) {
          const url = new URL(m[1], BASE).href;
          out.push({ docKey: url, title: decodeHtml(m[2]).trim(), docType: "", issuer: "", publishedOn: m[3], url });
        }
        if (out.length === before) {
          if (p === 0) throw new Error("목록 모양이 다릅니다(1쪽에서 줄을 찾지 못함)");
          break;
        }
      }
      return out;
    },
  };
}
