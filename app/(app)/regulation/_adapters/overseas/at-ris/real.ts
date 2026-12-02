// 실제 구현: 오스트리아 연방법령정보시스템(RIS) OGD API v2.6, 연방관보 원본(Bundesrecht, Applikation=BgblAuth) 본문 검색.
// 공식: https://data.bka.gv.at/ris/api/v2.6/ (예제 Content/Examples.zip 의 bgblauth.html 이 쓰는 칸 이름 그대로)
//   GET /Bundesrecht?Applikation=BgblAuth&Suchworte=<말>&DokumenteProSeite=Ten&Kundmachung.Von=<YYYY-MM-DD>
//   응답: OgdSearchResult.OgdDocumentResults.{Hits, OgdDocumentReference[].Data.Metadaten.{Technisch, Bundesrecht}}
// www.ris.bka.gv.at 는 프로그램 요청에 사람 확인 화면(503)을 띄워 쓰지 않는다. data.bka.gv.at 는 robots.txt 에 막힌 곳 없음.
// OGD 안내: 최대 초당 0.5회(요청 사이 2초), 병렬 연결 없음. 기간을 안 주면 응답이 수 MB라 최근 1년(Kundmachung.Von)만 묻는다.
// 정렬 칸(Sortierung.SortedByColumn) 값은 문서에서 확인하지 못해 쓰지 않고, 받은 뒤 발행일 최신 순으로 앞 5건.
// 표기(CC BY 4.0): "출처: 오스트리아 연방법령정보시스템".

import { PER_ITEM_LIMIT, seoulDaysAgo, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const API = "https://data.bka.gv.at/ris/api/v2.6/Bundesrecht";

type Ref = {
  Data?: {
    Metadaten?: {
      Technisch?: { ID?: string; Organ?: string };
      Allgemein?: { DokumentUrl?: string };
      Bundesrecht?: { Kurztitel?: string; Titel?: string; Eli?: string; BgblAuth?: { Bgblnummer?: string; Ausgabedatum?: string; Typ?: string } };
    };
  };
};

export function createAtRisReal(): OverseasSiteAdapter {
  return {
    source: "at-ris",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery): Promise<OverseasDoc[]> {
      const docs = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
        const url = `${API}?${new URLSearchParams({
          Applikation: "BgblAuth",
          Suchworte: term,
          DokumenteProSeite: "Ten",
          "Kundmachung.Von": seoulDaysAgo(365),
        })}`;
        const res = await client.fetch(url, { headers: { Accept: "application/json" } });
        const j = (await res.json()) as { OgdSearchResult?: { Error?: { Message?: string }; OgdDocumentResults?: { OgdDocumentReference?: Ref | Ref[] } } };
        const r = j.OgdSearchResult;
        if (!r) throw new Error("응답 모양이 다릅니다(OgdSearchResult 없음)");
        if (r.Error) throw new Error(`API 오류: ${String(r.Error.Message ?? "").slice(0, 120)}`);
        const refs = ([] as Ref[]).concat(r.OgdDocumentResults?.OgdDocumentReference ?? []);
        for (const ref of refs) {
          const m = ref.Data?.Metadaten;
          const id = m?.Technisch?.ID;
          const title = (m?.Bundesrecht?.Kurztitel || m?.Bundesrecht?.Titel || "").trim();
          if (!id || !title || docs.has(id)) continue;
          const b = m?.Bundesrecht?.BgblAuth;
          docs.set(id, {
            docKey: id,
            title,
            docType: [b?.Bgblnummer, b?.Typ].filter(Boolean).join(" · "),
            issuer: m?.Technisch?.Organ ?? "",
            publishedOn: b?.Ausgabedatum ?? null,
            url: m?.Bundesrecht?.Eli || m?.Allgemein?.DokumentUrl || "https://www.ris.bka.gv.at/",
          });
        }
      }
      return [...docs.values()]
        .sort((a, b) => (b.publishedOn ?? "").localeCompare(a.publishedOn ?? ""))
        .slice(0, PER_ITEM_LIMIT);
    },
  };
}
