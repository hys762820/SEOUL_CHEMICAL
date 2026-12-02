// 실제 구현: 호주 연방법령등록부(Federal Register of Legislation) 공개 API.
// 공식 명세: https://api.prod.legislation.gov.au/swagger/v1/swagger.json  GET /v1/titles (OData: $top, $orderby, $select)
// 최근 제정(makingDate) 500건을 한 번에 받는다. 제목에서 품목 이름 찾기는 overseas-check.ts 가 한다.
// robots.txt: www 는 Crawl-delay 10(요청 사이 10초), api 는 robots.txt 없음.
// 원문 주소는 사이트가 만드는 모양 https://www.legislation.gov.au/<id>/latest/text (2026-12-02 HTTP 200).
// 라이선스 CC BY 4.0: 화면에 정해진 출처 문구 + 받은 날짜 + 라이선스 링크(overseas-check.ts SOURCE_NOTICES).

import type { PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

const API = "https://api.prod.legislation.gov.au/v1/titles";
const TOP = 500;

type Title = { id?: string; name?: string; makingDate?: string; collection?: string };

export function createAuFrlReal(): OverseasSiteAdapter {
  return {
    source: "au-frl",
    mode: "real",
    async listRecent(client: PoliteClient): Promise<OverseasDoc[]> {
      const url = `${API}?$top=${TOP}&$orderby=${encodeURIComponent("makingDate desc")}&$select=id,name,makingDate,collection`;
      const res = await client.fetch(url, { headers: { Accept: "application/json" } });
      const j = (await res.json()) as { value?: Title[] };
      if (!Array.isArray(j.value)) throw new Error("응답 모양이 다릅니다(value 없음)");
      return j.value
        .filter((t) => t.id && t.name)
        .map((t) => ({
          docKey: t.id as string,
          title: (t.name as string).trim(),
          docType: t.collection ?? "",
          issuer: "",
          publishedOn: t.makingDate ? t.makingDate.slice(0, 10) : null,
          url: `https://www.legislation.gov.au/${t.id}/latest/text`,
        }));
    },
  };
}
