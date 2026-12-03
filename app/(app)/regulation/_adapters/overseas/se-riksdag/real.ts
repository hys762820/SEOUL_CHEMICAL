// 실제 구현: 스웨덴 의회 공개데이터(Riksdagens öppna data) 문서 목록 API, 법령집(SFS) 본문 검색.
// GET https://data.riksdagen.se/dokumentlista/?sok=<말>&doktyp=sfs&utformat=json&sort=datum&sortorder=desc&sz=200&p=<쪽>
//   응답: dokumentlista.{@traffar, dokument[]: dok_id, titel, datum, organ, beteckning, dokument_url_html}
// robots.txt 없음(404). 이용 조건: 출처 "Källa: Sveriges riksdag"(출처: 스웨덴 의회), 의회 이름·로고를 서비스 이름처럼 쓰지 않음.
// sort=datum 은 법령의 원래 날짜(처음 제정일) 순이라 날짜로는 올해 개정을 알 수 없다.
// 올해 개정 판단(2026-12-03 담당자 결정): 부제 undertitel "t.o.m. SFS 2026:2012"(마지막 개정 번호)의 연도가 since 의 연도 이상이면 남긴다
//   (처음 제정일 datum 이 since 이후인 새 법령도 남긴다). 날짜 조건(from/tom)은 datum 기준이라 쓰지 않고, 검색 결과를 모두 받아(200건씩 쪽) 여기서 거른다.
// 날짜 칸(2026-12-03 담당자 결정, 20-1단계):
//   - 공포일(publishedOn)은 비운다(null, 화면 "-"). 올해 개정의 공식 공포일(svenskforfattningssamling.se "Publicerad")은
//     그 사이트가 우리 요청에 403(Cloudflare)을 주어 받지 않는다.
//   - 처음 제정일 datum 은 enactedOn(표 enacted_on)에.
//   - 처음 본 날(first_seen_at) = riksdagen publicerad(의회 사이트에 통합본을 올린 시각, 스톡홀름 현지 시각으로 읽음). 화면에서 공포일이라고 부르지 않는다.
//   - 부제 undertitel 을 versionLabel(표 version_label)에 두고, 매일 실행에서 바뀌면 새 개정으로 본다(처음 본 날·시행일 다시).
//   - 시행일 = 정부 법령 등록부(Regeringskansliets rättsdatabaser, https://rkrattsbaser.gov.se/sfsr?bet=<번호>)에서 가장 최근 개정의 "Ikraft".
//     등록부에 그 개정이 아직 없으면 null("-"). robots.txt 없음(404). 문서마다 1번(1초 간격).
//   2026-12-03 확인: 품목 관련 SFS 중 2026년 개정 5건(검색어 23개, 요청 23번), 등록부 시행일 4/5.

import { seoulDaysAgo, type EffectiveInfo, type PoliteClient } from "../common";
import { htmlText, latestAmendment, readSfsrIkraft, zonedToIso } from "../../../_lib/effective-text";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const API = "https://data.riksdagen.se/dokumentlista/";
const SFSR = "https://rkrattsbaser.gov.se/sfsr";
const PAGE = 200;
/** 한 검색어에서 넘길 쪽 수 상한 */
const MAX_PAGES = 5;

type Dok = {
  dok_id?: string;
  titel?: string;
  datum?: string;
  organ?: string;
  beteckning?: string;
  dokument_url_html?: string;
  undertitel?: string;
  subtitel?: string;
  publicerad?: string;
};

/** 부제 "t.o.m. SFS 2026:2012" 의 연도(없으면 null) */
export function amendedYear(undertitel: string | undefined): number | null {
  const m = (undertitel ?? "").match(/t\.o\.m\.\s*SFS\s*(\d{4}):/);
  return m ? Number(m[1]) : null;
}

const ymd10 = (v: string | undefined) => (/^\d{4}-\d{2}-\d{2}/.test(v ?? "") ? (v as string).slice(0, 10) : null);
/** riksdagen publicerad("2026-12-02 04:40:00", 스톡홀름 현지 시각) → ISO */
const publiceradIso = (v: string | undefined) => (v ? zonedToIso(v, "Europe/Stockholm") : null);
/** 문서 번호 sfs-2008-245 → SFS 번호 2008:245 */
const sfsNumber = (docKey: string) => docKey.match(/^sfs-(\d{4})-(\d+)$/)?.slice(1).join(":") ?? null;

export function createSeRiksdagReal(): OverseasSiteAdapter {
  return {
    source: "se-riksdag",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]> {
      const sinceYear = Number(since.slice(0, 4));
      const docs = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
        for (let page = 1; page <= MAX_PAGES; page++) {
          const url = `${API}?${new URLSearchParams({ sok: term, doktyp: "sfs", utformat: "json", sort: "datum", sortorder: "desc", sz: String(PAGE), p: String(page) })}`;
          const res = await client.fetch(url, { headers: { Accept: "application/json" } });
          const j = (await res.json()) as { dokumentlista?: { dokument?: Dok[] | Dok; "@sidor"?: string } };
          if (!j.dokumentlista) throw new Error("응답 모양이 다릅니다(dokumentlista 없음)");
          const list = ([] as Dok[]).concat(j.dokumentlista.dokument ?? []);
          for (const d of list) {
            if (!d.dok_id || !d.titel || docs.has(d.dok_id)) continue;
            const datum = ymd10(d.datum);
            const year = amendedYear(d.undertitel);
            if (!((datum && datum >= since) || (year !== null && year >= sinceYear))) continue; // 올해 개정·제정만
            const html = d.dokument_url_html ?? "";
            docs.set(d.dok_id, {
              docKey: d.dok_id,
              title: d.titel.replace(/\s+/g, " ").trim(),
              docType: d.beteckning ? `SFS ${d.beteckning}` : "",
              issuer: d.organ ?? "",
              publishedOn: null,
              enactedOn: datum,
              seenAt: publiceradIso(d.publicerad),
              versionLabel: d.undertitel?.trim() || null,
              url: html.startsWith("//") ? `https:${html}` : html || `https://data.riksdagen.se/dokument/${d.dok_id}.html`,
            });
          }
          if (list.length === 0 || page >= Number(j.dokumentlista["@sidor"] ?? 1)) break;
        }
      }
      return [...docs.values()];
    },
    /** 시행일: 등록부에서 가장 최근 개정(부제의 번호)의 Ikraft. 부제가 없거나 등록부에 그 개정이 없으면 null */
    async fetchEffective(client: PoliteClient, doc: { docKey: string; versionLabel?: string | null }): Promise<EffectiveInfo | null> {
      const base = sfsNumber(doc.docKey);
      const amendment = latestAmendment(doc.versionLabel);
      if (!base || !amendment) return null;
      const res = await client.fetch(`${SFSR}?${new URLSearchParams({ bet: base })}`, { headers: { Accept: "text/html" } });
      const r = readSfsrIkraft(htmlText(await res.text()), amendment, seoulDaysAgo(0));
      return { date: r.date, multi: r.multi, source: r.source };
    },
    /** 기존 줄 채우기: riksdagen 문서 상태에서 부제·반영 시각·처음 제정일 */
    async fetchVersion(client: PoliteClient, doc: { docKey: string }) {
      const res = await client.fetch(`https://data.riksdagen.se/dokumentstatus/${encodeURIComponent(doc.docKey)}.json`, { headers: { Accept: "application/json" } });
      const j = (await res.json()) as { dokumentstatus?: { dokument?: Dok } };
      const d = j.dokumentstatus?.dokument;
      if (!d) throw new Error("응답 모양이 다릅니다(dokumentstatus.dokument 없음)");
      return { versionLabel: (d.subtitel ?? d.undertitel)?.trim() || null, seenAt: publiceradIso(d.publicerad), enactedOn: ymd10(d.datum), publishedOn: null };
    },
  };
}
