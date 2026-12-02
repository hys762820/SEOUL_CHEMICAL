// 실제 구현: 스웨덴 의회 공개데이터(Riksdagens öppna data) 문서 목록 API, 법령집(SFS) 본문 검색.
// GET https://data.riksdagen.se/dokumentlista/?sok=<말>&doktyp=sfs&utformat=json&sort=datum&sortorder=desc&sz=5
//   응답: dokumentlista.{@traffar, dokument[]: dok_id, titel, datum, organ, beteckning, dokument_url_html}
// robots.txt 없음(404). 이용 조건: 출처 "Källa: Sveriges riksdag"(출처: 스웨덴 의회), 의회 이름·로고를 서비스 이름처럼 쓰지 않음.
// sort=datum 은 법령의 원래 날짜(공포일) 순이다.

import { PER_ITEM_LIMIT, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const API = "https://data.riksdagen.se/dokumentlista/";

type Dok = { dok_id?: string; titel?: string; datum?: string; organ?: string; beteckning?: string; dokument_url_html?: string };

export function createSeRiksdagReal(): OverseasSiteAdapter {
  return {
    source: "se-riksdag",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery): Promise<OverseasDoc[]> {
      const docs = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
        const url = `${API}?${new URLSearchParams({ sok: term, doktyp: "sfs", utformat: "json", sort: "datum", sortorder: "desc", sz: String(PER_ITEM_LIMIT) })}`;
        const res = await client.fetch(url, { headers: { Accept: "application/json" } });
        const j = (await res.json()) as { dokumentlista?: { dokument?: Dok[] } };
        if (!j.dokumentlista) throw new Error("응답 모양이 다릅니다(dokumentlista 없음)");
        for (const d of j.dokumentlista.dokument ?? []) {
          if (!d.dok_id || !d.titel || docs.has(d.dok_id)) continue;
          const html = d.dokument_url_html ?? "";
          docs.set(d.dok_id, {
            docKey: d.dok_id,
            title: d.titel.replace(/\s+/g, " ").trim(),
            docType: d.beteckning ? `SFS ${d.beteckning}` : "",
            issuer: d.organ ?? "",
            publishedOn: /^\d{4}-\d{2}-\d{2}/.test(d.datum ?? "") ? (d.datum as string).slice(0, 10) : null,
            url: html.startsWith("//") ? `https:${html}` : html || `https://data.riksdagen.se/dokument/${d.dok_id}.html`,
          });
        }
      }
      return [...docs.values()].slice(0, PER_ITEM_LIMIT);
    },
  };
}
