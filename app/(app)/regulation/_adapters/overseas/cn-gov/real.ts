// 실제 구현: 중국 국무원 "最新政策" 목록.
// 목록 화면(https://www.gov.cn/zhengce/zuixin/)이 스크립트로 읽는 파일 ZUIXINZHENGCE.json 을 한 번 받는다
// (2026-12-02 확인: [{TITLE, SUB_TITLE, URL, DOCRELPUBTIME}] 1,118건, 2020년부터). 검색은 없다. 날짜 since 이후 줄만 돌려준다.
// robots.txt 는 /zhengce/zuixin/ 과 /zhengce/content/ 를 막지 않는다.
//
// 공산당 내부 문서 빼기: 주소가 /zhengce/content/ 로 시작하는 것(국무원·국무원판공청 발문, 쪽에 "发文机关" 칸이 있음)만 쓴다.
// /zhengce/<연월>/ 과 /xinwen/ 주소는 中共中央·中共中央办公厅(국무원판공청 공동 포함)·中办印发 문서와
// 기관 편제 규정이 섞여 있어 모두 뺀다(2026-12-02: 1,118건 중 796건이 /zhengce/content/, 그 제목에 中共·党中央 등 0건).

import type { PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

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
  };
}
