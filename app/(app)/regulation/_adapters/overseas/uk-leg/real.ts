// 실제 구현: 영국 legislation.gov.uk 하위법령(secondary) 본문 검색 피드(Atom).
// GET https://www.legislation.gov.uk/secondary/data.feed?text=<검색식>&results-count=20&sort=published
//   text 의 OR 는 "또는"(2026-12-02 확인: glycerol 59건, glycerol OR "56-81-5" 59건, 둘을 함께 4건). sort=published 는 발행일 최신 순.
// 한 항목: <id>(문서 주소, http://www.legislation.gov.uk/id/uksi/2026/543), <title>, <published>, <ukm:DocumentMainType Value=…>,
//   rel 없는 <link href=".../made"/>(원문 화면).
// robots.txt: Crawl-delay 5(요청 사이 5초), */data.pdf·*/data.docx 막음(쓰지 않음).
// 시행일은 문서마다 made/data.xml 로 따로 묻는다(새 문서와 기존 줄 채우기만, 요청 사이 5초).
// 표기: "영국 공공정보 라이선스(Open Government Licence)에 따른 공공부문 정보를 포함함".
// 잡음 빼기(2026-12-02 담당자 결정):
//   A.  제목이 "Correction Slip"(정정표)으로 시작하면 뺀다(시험 실행 154건 중 12건).
//   B'. (2026-12-03 바꿈) "최근 5년" 대신 발행일 since 이후만. 발행일 최신 순으로 50건씩 쪽(page)을 넘기다 since 보다 이른 발행일이 나오면 멈춘다.
// 요청 상한: 사이트 규칙 5분에 1,500번. 요청 사이 5초라 5분에 많아야 60번이다.

import { decodeHtml, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const FEED = "https://www.legislation.gov.uk/secondary/data.feed";
const PAGE = 50;
/** 한 품목에서 넘길 쪽 수 상한 */
const MAX_PAGES = 10;
const CORRECTION_SLIP = /^correction slip\b/i;

export function ukText(q: SearchQuery): string {
  const parts = q.terms.map((t) => (/\s/.test(t) ? `"${t}"` : t));
  if (q.cas) parts.push(`"${q.cas}"`);
  return parts.join(" OR ");
}

const https = (u: string) => u.replace(/^http:\/\//, "https://");

export function createUkLegReal(): OverseasSiteAdapter {
  return {
    source: "uk-leg",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]> {
      const text = ukText(q);
      if (!text) return [];
      const out: OverseasDoc[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const url = `${FEED}?${new URLSearchParams({ text, "results-count": String(PAGE), sort: "published", page: String(page) })}`;
        const res = await client.fetch(url, { headers: { Accept: "application/atom+xml" } });
        const xml = await res.text();
        if (!xml.includes("<feed")) throw new Error("응답 모양이 다릅니다(Atom 피드 아님)");
        const entries = xml.split("<entry>").slice(1);
        let older = false;
        for (const entry of entries) {
          const published = entry.match(/<published>(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
          if (!published) continue;
          if (published < since) {
            older = true; // B'. since 이후만(최신 순이라 여기서 멈춘다)
            continue;
          }
          const id = entry.match(/<id>([^<]+)<\/id>/)?.[1];
          const title = decodeHtml(entry.match(/<title>([^<]*)<\/title>/)?.[1] ?? "").trim();
          if (!id || !title) continue; // 제목이 빈 항목(웨일스어만 있는 문서 등)은 건너뛴다
          if (CORRECTION_SLIP.test(title)) continue; // A. 정정표
          const view = entry.match(/<link href="([^"]+)"\s*\/>/)?.[1] ?? id;
          out.push({
            docKey: id,
            title,
            docType: entry.match(/<ukm:DocumentMainType Value="([^"]+)"/)?.[1] ?? "",
            issuer: "",
            publishedOn: published,
            url: https(view),
          });
        }
        if (older || entries.length < PAGE || !/rel="next"/.test(xml)) break;
      }
      // 시행일은 피드에 없어 새 문서만 따로 묻는다(fetchEffective). effectiveOn 을 비워 둔다(undefined).
      return out;
    },
    /**
     * 시행일: 문서 XML(GET /<종류>/<연도>/<번호>/made/data.xml, robots 가 막지 않음)의 <ukm:ComingIntoForce> 안 <ukm:DateTime Date="…"/>.
     * 2026-12-02 확인: uksi/2026/983 → 2026-09-29, nisr/2026/89 → 2026-06-08. 날짜가 여러 개(조항마다 시행)면 가장 이른 날. 없으면 null.
     */
    async fetchEffective(client: PoliteClient, doc: { docKey: string }): Promise<string | null> {
      const path = doc.docKey.replace(/^https?:\/\/www\.legislation\.gov\.uk\/id\//, "");
      if (!/^[a-z]+\/\d{4}\/\d+$/.test(path)) return null;
      const res = await client.fetch(`https://www.legislation.gov.uk/${path}/made/data.xml`, { headers: { Accept: "application/xml" } });
      const xml = await res.text();
      const block = xml.match(/<ukm:ComingIntoForce>([\s\S]*?)<\/ukm:ComingIntoForce>/)?.[1] ?? "";
      const dates = [...block.matchAll(/Date="(\d{4}-\d{2}-\d{2})"/g)].map((m) => m[1]).sort();
      return dates[0] ?? null;
    },
  };
}
