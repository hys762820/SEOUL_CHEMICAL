// 실제 구현: 중국 국무원 "最新政策" 목록.
// 목록 화면(https://www.gov.cn/zhengce/zuixin/)이 스크립트로 읽는 파일 ZUIXINZHENGCE.json 을 한 번 받는다
// (2026-12-02 확인: [{TITLE, SUB_TITLE, URL, DOCRELPUBTIME}] 1,118건, 2020년부터). 검색은 없다. 날짜 since 이후 줄만 돌려준다.
// robots.txt 는 /zhengce/zuixin/ 과 /zhengce/content/ 를 막지 않는다.
//
// 공산당 내부 문서 빼기: 주소가 /zhengce/content/ 로 시작하는 것(국무원·국무원판공청 발문, 쪽에 "发文机关" 칸이 있음)만 쓴다.
// /zhengce/<연월>/ 과 /xinwen/ 주소는 中共中央·中共中央办公厅(국무원판공청 공동 포함)·中办印发 문서와
// 기관 편제 규정이 섞여 있어 모두 뺀다(2026-12-02: 1,118건 중 796건이 /zhengce/content/, 그 제목에 中共·党中央 등 0건).

// 본문(2026-12-03, 20-2단계): 문서 쪽 HTML 의 #UCAP-CONTENT 영역(12/3 확인 87건 모두 있음). 첨부 파일은 받지 않는다.
//   시행일 = 본문 첫 "自…起施行" 문장(_lib/effective-text.ts readCnEffective). "自公布之日/自发布之日" 은 쪽 머리 "发布日期"(없으면 목록 날짜).
//   검색(sousuo.www.gov.cn)은 robots.txt 가 모두 막아 쓰지 않는다.

import { divBlock, type EffectiveInfo, type PoliteClient } from "../common";
import { htmlText, readCnEffective, squeezeCnDate, ymdOf } from "../../../_lib/effective-text";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

/** 쪽 머리 "发布日期：2026年11月30日"(숫자 사이 공백 지움) → YYYY-MM-DD */
function announcedOn(html: string): string | null {
  const m = squeezeCnDate(htmlText(html)).match(/发\s*布\s*日\s*期[:：\s]*(\d{4})年(\d{1,2})月(\d{1,2})日/);
  return m ? ymdOf(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

const LIST_URL = "https://www.gov.cn/zhengce/zuixin/ZUIXINZHENGCE.json";
const STATE_COUNCIL_PATH = /^https:\/\/www\.gov\.cn\/zhengce\/content\//;

type Row = { TITLE?: string; SUB_TITLE?: string; URL?: string; DOCRELPUBTIME?: string };

export function createCnGovReal(): OverseasSiteAdapter {
  return {
    source: "cn-gov",
    mode: "real",
    async listRecent(client: PoliteClient, since: string): Promise<OverseasDoc[]> {
      const res = await client.fetch(LIST_URL);
      const rows = (await res.json()) as Row[];
      if (!Array.isArray(rows)) throw new Error("목록 모양이 다릅니다(배열이 아님)");
      return rows
        .filter((r) => typeof r.URL === "string" && STATE_COUNCIL_PATH.test(r.URL) && r.TITLE)
        .map((r) => ({
          docKey: r.URL as string,
          title: String(r.TITLE).trim(),
          docType: "",
          issuer: "",
          publishedOn: /^\d{4}-\d{2}-\d{2}$/.test(r.DOCRELPUBTIME ?? "") ? (r.DOCRELPUBTIME as string) : null,
          url: r.URL as string,
        }))
        .filter((d) => d.publishedOn !== null && d.publishedOn >= since);
    },
    async fetchBody(client: PoliteClient, doc: { url: string; publishedOn: string | null }): Promise<{ found: boolean; text: string; effective: EffectiveInfo }> {
      if (!STATE_COUNCIL_PATH.test(doc.url)) return { found: false, text: "", effective: { date: null } };
      const html = await (await client.fetch(doc.url)).text();
      const block = divBlock(html, /<div[^>]*\bid="UCAP-CONTENT"[^>]*>/i);
      if (!block) return { found: false, text: "", effective: { date: null } };
      const text = htmlText(block);
      const r = readCnEffective(text, announcedOn(html) ?? doc.publishedOn);
      return { found: true, text, effective: { date: r.date, multi: r.multi, source: r.source } };
    },
  };
}
