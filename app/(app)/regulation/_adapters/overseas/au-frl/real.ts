// 실제 구현: 호주 연방법령등록부(Federal Register of Legislation) 공개 API.
// 공식 명세: https://api.prod.legislation.gov.au/swagger/v1/swagger.json  GET /v1/titles (OData: $top, $orderby, $select)
// 최근 제정(makingDate) 순으로 500건씩($top, $skip) 받다가 since 보다 이른 제정일이 나오면 멈춘다. 제목에서 품목 이름 찾기는 overseas-check.ts 가 한다.
// $skip 은 OData 표준 칸이지만 2026-12-03 에는 호주 낮이라 실제로 확인하지 못했다. 다음 쪽 첫 줄이 앞 쪽과 같으면(무시된 것) 오류로 멈춘다.
// 대량 요청은 현지 08:00~20:00(UTC+10)을 피한다(올해 이력 불러오기는 시간을 확인한다).
// robots.txt: www 는 Crawl-delay 10(요청 사이 10초), api 는 robots.txt 없음.
// 원문 주소는 사이트가 만드는 모양 https://www.legislation.gov.au/<id>/latest/text (2026-12-02 HTTP 200).
// 시행일은 문서마다 versions/find 로 따로 묻는다(새 문서와 기존 줄 채우기만, 요청 사이 10초).
// 라이선스 CC BY 4.0: 화면에 정해진 출처 문구 + 받은 날짜 + 라이선스 링크(overseas-check.ts SOURCE_NOTICES).

import { seoulDaysAgo, ymd, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

const API = "https://api.prod.legislation.gov.au/v1/titles";
const TOP = 500;
/** 넘길 쪽 수 상한(500건씩) */
const MAX_PAGES = 60;

type Title = { id?: string; name?: string; makingDate?: string; collection?: string };

export function createAuFrlReal(): OverseasSiteAdapter {
  return {
    source: "au-frl",
    mode: "real",
    async listRecent(client: PoliteClient, since: string): Promise<OverseasDoc[]> {
      const out: OverseasDoc[] = [];
      let prevFirst = "";
      for (let page = 0; page < MAX_PAGES; page++) {
        const url = `${API}?$top=${TOP}&$skip=${page * TOP}&$orderby=${encodeURIComponent("makingDate desc")}&$select=id,name,makingDate,collection`;
        const res = await client.fetch(url, { headers: { Accept: "application/json" } });
        const j = (await res.json()) as { value?: Title[] };
        if (!Array.isArray(j.value)) throw new Error("응답 모양이 다릅니다(value 없음)");
        const first = j.value[0]?.id ?? "";
        if (page > 0 && first && first === prevFirst) throw new Error("다음 쪽이 앞 쪽과 같습니다($skip 이 듣지 않음)");
        prevFirst = first;
        let older = false;
        for (const t of j.value) {
          if (!t.id || !t.name) continue;
          const made = t.makingDate ? t.makingDate.slice(0, 10) : null;
          if (!made) continue;
          if (made < since) {
            older = true;
            continue;
          }
          out.push({
            docKey: t.id,
            title: t.name.trim(),
            docType: t.collection ?? "",
            issuer: "",
            publishedOn: made,
            url: `https://www.legislation.gov.au/${t.id}/latest/text`,
            // 시행일은 목록에 없어 새 문서만 따로 묻는다(fetchEffective). effectiveOn 은 비워 둔다(undefined).
          });
        }
        if (older || j.value.length < TOP) break;
      }
      return out;
    },
    /**
     * 시행일: GET /v1/versions/find(titleid='<id>',asat=<오늘>) 의 start(오늘 기준 판이 시작한 날).
     * 2026-12-02 확인: F2026N00895 → start 2026-12-02(제정일과 같음). 판을 못 찾으면(404) null.
     */
    async fetchEffective(client: PoliteClient, doc: { docKey: string }): Promise<string | null> {
      if (!/^[A-Z0-9]+$/.test(doc.docKey)) return null;
      const today = seoulDaysAgo(0);
      const res = await client.fetch(`https://api.prod.legislation.gov.au/v1/versions/find(titleid='${doc.docKey}',asat=${today})`, { headers: { Accept: "application/json" } }, [404]);
      if (res.status === 404) return null;
      const j = (await res.json()) as { start?: string | null };
      return ymd(j.start);
    },
  };
}
