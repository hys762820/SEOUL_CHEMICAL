// 실제 구현: 미국 연방관보(Federal Register) API. 인증키 없음.
// 공식 안내: https://www.federalregister.gov/developers/documentation/api/v1  GET /api/v1/documents.json
//   conditions[term] (여러 말은 "|" 로 "또는", 2026-12-02 확인: "OR" 는 0건), conditions[agencies][], conditions[publication_date][gte],
//   order=newest, per_page, fields[]
// robots.txt 는 /api/ 를 막지 않는다(/documents/search 등 화면 검색만 막음).
// 검색어: 품목 영어 이름 + "CAS" + "HS 6자리(2905.45 모양)". 기관 11곳(100단계 DEA 추가, 기관은 검색식 하나에 같이 들어가 요청 수는 그대로), 발행일 since 이후 전부(100건씩 쪽을 끝까지, next_page_url 이 없을 때까지).
// 시행일 = effective_on(검색에 받는 칸으로 더함. 2026-12-02 확인: Rule 2026-22576 → 2027-01-04, Notice 는 null).
//   기존 줄 채우기는 GET /api/v1/documents/<번호>.json?fields[]=effective_on (fetchEffective).

import { ymd, type PoliteClient } from "../common";
import { DEA_SLUG, isDeaPersonalNotice, usAgencyName } from "./dea";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const API = "https://www.federalregister.gov/api/v1/documents.json";
const PER_PAGE = 100;
/** 한 품목에서 넘길 쪽 수 상한(2026-12-03 올해 이력: 가장 많은 4. 인산도 26건이라 1쪽) */
const MAX_PAGES = 20;

/** 관련 기관 11곳(연방관보 기관 목록의 slug, 2026-12-02 /api/v1/agencies.json 에서 모두 확인, DEA 는 2026-12-10) */
export const US_AGENCIES = [
  "environmental-protection-agency", // EPA
  "food-and-drug-administration", // FDA
  "international-trade-administration", // ITA(반덤핑 등)
  "international-trade-commission", // USITC
  "u-s-customs-and-border-protection", // CBP
  "occupational-safety-and-health-administration", // OSHA
  "pipeline-and-hazardous-materials-safety-administration", // PHMSA(위험물 운송)
  "trade-representative-office-of-united-states", // USTR
  "industry-and-security-bureau", // BIS(수출 통제)
  "agricultural-marketing-service", // AMS
  DEA_SLUG, // DEA(마약단속국: 전구물질 List I·II 지정, 100단계). 처분·업체 등록 공지는 읽는 단계에서 버린다(dea.ts)
] as const;

type Doc = {
  document_number?: string;
  abstract?: string | null;
  title?: string;
  type?: string;
  publication_date?: string;
  effective_on?: string | null;
  html_url?: string;
  agencies?: { name?: string; slug?: string }[];
};

/** 검색식: 이름은 그대로, CAS·HS 는 따옴표로 묶어 "|" 로 잇는다. */
export function usTerm(q: SearchQuery): string {
  const parts = q.terms.map((t) => (/\s/.test(t) ? `"${t}"` : t));
  if (q.cas) parts.push(`"${q.cas}"`);
  if (/^\d{6}$/.test(q.hs6)) parts.push(`"${q.hs6.slice(0, 4)}.${q.hs6.slice(4)}"`);
  return parts.join(" | ");
}

export function createUsFrReal(): OverseasSiteAdapter {
  return {
    source: "us-fr",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]> {
      const term = usTerm(q);
      if (!term) return [];
      const out: OverseasDoc[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const qs = new URLSearchParams({
          "conditions[term]": term,
          "conditions[publication_date][gte]": since,
          order: "newest",
          per_page: String(PER_PAGE),
          page: String(page),
        });
        for (const a of US_AGENCIES) qs.append("conditions[agencies][]", a);
        for (const f of ["document_number", "title", "abstract", "type", "publication_date", "effective_on", "html_url", "agencies"]) qs.append("fields[]", f);
        const res = await client.fetch(`${API}?${qs}`, { headers: { Accept: "application/json" } });
        const j = (await res.json()) as { results?: Doc[]; count?: number; next_page_url?: string | null };
        if (j.count === undefined) throw new Error("응답 모양이 다릅니다(count 없음)");
        for (const d of j.results ?? []) {
          if (!d.document_number || !d.title || !d.html_url) continue;
          if (isDeaPersonalNotice(d)) continue; // 100단계: DEA 개인·업체 처분·등록 신청 공지는 저장하지 않는다(다른 기관에는 쓰지 않음)
          out.push({
            docKey: d.document_number,
            title: d.title.trim(),
            officialAbstract: d.abstract ?? undefined,
            docType: d.type ?? "",
            issuer: (d.agencies ?? []).map(usAgencyName).filter(Boolean).join(" · "),
            publishedOn: d.publication_date ?? null,
            effectiveOn: ymd(d.effective_on),
            url: d.html_url,
          });
        }
        if (!j.next_page_url) break;
      }
      return out;
    },
    async fetchEffective(client: PoliteClient, doc: { docKey: string }): Promise<string | null> {
      const res = await client.fetch(`https://www.federalregister.gov/api/v1/documents/${encodeURIComponent(doc.docKey)}.json?fields[]=effective_on`, {
        headers: { Accept: "application/json" },
      });
      const j = (await res.json()) as { effective_on?: string | null };
      return ymd(j.effective_on);
    },
  };
}
