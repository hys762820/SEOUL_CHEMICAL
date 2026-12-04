// 실제 구현: 중국 응급관리부 "通知公告" 목록(https://www.mem.gov.cn/gk/tzgg/). 검색은 없다.
// 쪽 주소: index.shtml, index_1.shtml, index_2.shtml … (2026-12-02 확인: 전체 25쪽, 872건, 1쪽 20건, 최신 순).
// 최신 순이라 since 보다 이른 날짜가 나오는 쪽까지만 읽는다(상한 MAX_PAGES 쪽). robots.txt 가 없다(404).
// 2026-12-03 확인: 2026년 공고 100건이 6쪽까지.
// 한 줄 모양: <a href="../zfxxgkpt/fdzdgknr/202611/t20261130_741166.shtml">제목<span>2026-11-30</span></a>

// 본문(2026-12-03, 20-2단계): 문서 쪽 HTML 의 #content 영역, 없으면 .Section0(공고형). 둘 다 없으면 "본문 못 찾음". 첨부 파일은 받지 않는다.
//   style·script 는 htmlText 가 먼저 지운다(@font-face 글자가 섞이지 않게).
//   시행일 = 본문 첫 "自…起施行" 문장, 없으면 표준 승인 공고 표의 "实施日期"(날짜 여러 개면 "외", 숫자 사이 공백 지움). 쪽 머리 "发布日期" 가 발표일.

import { decodeHtml, divBlock, seoulDaysAgo, type EffectiveInfo, type PoliteClient } from "../common";
import { htmlText, readCnEffective, readCnStandardTable, squeezeCnDate, ymdOf } from "../../../_lib/effective-text";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

/** 쪽 머리 "发布日期：2026年11月30日"(숫자 사이 공백 지움) → YYYY-MM-DD */
function announcedOn(html: string): string | null {
  const m = squeezeCnDate(htmlText(html)).match(/发\s*布\s*日\s*期[:：\s]*(\d{4})年(\d{1,2})月(\d{1,2})日/);
  return m ? ymdOf(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

const BASE = "https://www.mem.gov.cn/gk/tzgg/";
const MAX_PAGES = 25;
const ROW = /<a href="([^"]+\.shtml)">([^<]+)<span>(\d{4}-\d{2}-\d{2})<\/span><\/a>/g;

export function createCnMemReal(): OverseasSiteAdapter {
  return {
    source: "cn-mem",
    mode: "real",
    async listRecent(client: PoliteClient, since: string): Promise<OverseasDoc[]> {
      const out: OverseasDoc[] = [];
      for (let p = 0; p < MAX_PAGES; p++) {
        const res = await client.fetch(BASE + (p === 0 ? "index.shtml" : `index_${p}.shtml`));
        const html = await res.text();
        let rows = 0;
        let older = false;
        for (const m of html.matchAll(ROW)) {
          rows += 1;
          if (m[3] < since) {
            older = true;
            continue;
          }
          const url = new URL(m[1], BASE).href;
          out.push({ docKey: url, title: decodeHtml(m[2]).trim(), docType: "", issuer: "", publishedOn: m[3], url });
        }
        if (rows === 0 && p === 0) throw new Error("목록 모양이 다릅니다(1쪽에서 줄을 찾지 못함)");
        if (rows === 0 || older) break;
      }
      return out;
    },
    async fetchBody(client: PoliteClient, doc: { url: string; publishedOn: string | null }): Promise<{ found: boolean; text: string; effective: EffectiveInfo }> {
      if (!doc.url.startsWith("https://www.mem.gov.cn/")) return { found: false, text: "", effective: { date: null } };
      const html = await (await client.fetch(doc.url)).text();
      const block = divBlock(html, /<div[^>]*\bid="content"[^>]*>/i) ?? divBlock(html, /<div[^>]*\bclass="[^"]*\bSection0\b[^"]*"[^>]*>/i);
      if (!block) return { found: false, text: "", effective: { date: null } };
      const text = htmlText(block);
      let r = readCnEffective(text, announcedOn(html) ?? doc.publishedOn);
      if (!r.date) r = readCnStandardTable(text, seoulDaysAgo(0));
      return { found: true, text, effective: { date: r.date, multi: r.multi, source: r.source } };
    },
  };
}
