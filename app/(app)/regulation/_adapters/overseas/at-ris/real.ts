// 실제 구현: 오스트리아 연방법령정보시스템(RIS) OGD API v2.6, 연방관보 원본(Bundesrecht, Applikation=BgblAuth) 본문 검색.
// 공식: https://data.bka.gv.at/ris/api/v2.6/ (예제 Content/Examples.zip 의 bgblauth.html 이 쓰는 칸 이름 그대로)
//   GET /Bundesrecht?Applikation=BgblAuth&Suchworte=<말>&DokumenteProSeite=Ten&Kundmachung.Von=<YYYY-MM-DD>
//   응답: OgdSearchResult.OgdDocumentResults.{Hits, OgdDocumentReference[].Data.Metadaten.{Technisch, Bundesrecht}}
// www.ris.bka.gv.at 는 프로그램 요청에 사람 확인 화면(503)을 띄워 쓰지 않는다. data.bka.gv.at 는 robots.txt 에 막힌 곳 없음.
// OGD 안내: 최대 초당 0.5회(요청 사이 2초), 병렬 연결 없음. 대량 요청은 현지 밤(20:00~05:00)에만(올해 이력 불러오기는 시간을 확인한다).
// 발행일 since 이후(Kundmachung.Von)만 묻고, 100건씩(DokumenteProSeite=OneHundred, Seitennummer) Hits 만큼 쪽을 넘긴다(2026-12-03 확인: 올해 품목 관련 2건).
// 표기(CC BY 4.0): "출처: 오스트리아 연방법령정보시스템".
// 시행일(2026-12-03): 관보 본문 HTML https://ogd.ris.bka.gv.at/Dokumente/BgblAuth/<ID>/<ID>.html 의 "… tritt mit 1. Jänner 2027 in Kraft." 문장
//   (읽기 규칙 _lib/effective-text.ts readAtEffective). 문서마다 1번, 2초 간격. 여러 건은 현지 밤(20:00~05:00)에만.
//   ogd.ris.bka.gv.at 의 robots.txt 는 ris.bka.gv.at 로 넘어가 503(사람 확인)이라 확인하지 못했다(담당자 결정으로 진행).
//   응답이 403·503 이거나 관보 본문이 아니면(사람 확인 화면) SiteStopError 로 그 사이트의 남은 요청을 멈춘다.

import { SiteStopError, seoulDaysAgo, type EffectiveInfo, type PoliteClient } from "../common";
import { htmlText, readAtEffective } from "../../../_lib/effective-text";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const API = "https://data.bka.gv.at/ris/api/v2.6/Bundesrecht";
/** 한 검색어에서 넘길 쪽 수 상한(100건씩) */
const MAX_PAGES = 10;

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
    async search(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]> {
      const docs = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
        for (let page = 1; page <= MAX_PAGES; page++) {
          const url = `${API}?${new URLSearchParams({
            Applikation: "BgblAuth",
            Suchworte: term,
            DokumenteProSeite: "OneHundred",
            Seitennummer: String(page),
            "Kundmachung.Von": since,
          })}`;
          const res = await client.fetch(url, { headers: { Accept: "application/json" } });
          const j = (await res.json()) as {
            OgdSearchResult?: { Error?: { Message?: string }; OgdDocumentResults?: { Hits?: { "#text"?: string }; OgdDocumentReference?: Ref | Ref[] } };
          };
          const r = j.OgdSearchResult;
          if (!r) throw new Error("응답 모양이 다릅니다(OgdSearchResult 없음)");
          if (r.Error) throw new Error(`API 오류: ${String(r.Error.Message ?? "").slice(0, 120)}`);
          const hits = Number(r.OgdDocumentResults?.Hits?.["#text"] ?? 0);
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
          if (refs.length === 0 || page * 100 >= hits) break;
        }
      }
      return [...docs.values()]
        .filter((d) => !d.publishedOn || d.publishedOn >= since)
        .sort((a, b) => (b.publishedOn ?? "").localeCompare(a.publishedOn ?? ""));
    },
    async fetchEffective(client: PoliteClient, doc: { docKey: string; publishedOn?: string | null }): Promise<EffectiveInfo | null> {
      if (!/^BGBLA_\d{4}_[A-Z]+_\d+$/.test(doc.docKey)) return null;
      const url = `https://ogd.ris.bka.gv.at/Dokumente/BgblAuth/${doc.docKey}/${doc.docKey}.html`;
      const res = await client.fetch(url, { headers: { Accept: "text/html" } }, [403, 503]);
      if (res.status === 403 || res.status === 503) throw new SiteStopError(`오스트리아 본문 HTTP ${res.status}: 남은 요청을 멈춤`);
      const html = await res.text();
      if (!/Bundesgesetzblatt|BGBl/i.test(html)) throw new SiteStopError("오스트리아 본문이 아닌 화면(사람 확인 화면일 수 있음): 남은 요청을 멈춤");
      const r = readAtEffective(htmlText(html), doc.publishedOn ?? null, seoulDaysAgo(0));
      return { date: r.date, multi: r.multi, source: r.source };
    },
  };
}
