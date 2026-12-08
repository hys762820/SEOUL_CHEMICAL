// 실제 구현: EU 출판국(Publications Office) CELLAR SPARQL 공개 창구(2026-12-04, 29단계).
//   주소 https://publications.europa.eu/webapi/rdf/sparql (키 없음, robots.txt 허용: /webapi/ 막힘 없음). GET ?query=…&format=application/sparql-results+json
//   한 번에 since 이후 EU 법령(CELEX 3번 부문, 규칙 R·지침 L·결정 D)의 CELEX 번호·영어 제목·문서일·관보 게재일·시행일. 2026년 전체가 1번에 온다(약 1.8MB, 4초).
// - 하루 1번(최근 30일). since 가 지난해이면 그해 CELEX 도 같이 묻는다(resource_legal_year).
// - 공포일 = 관보 게재일(cdm:official-journal-act_date_publication)이 있으면 그 값, 없으면 문서일(cdm:work_date_document). dateBasis 에 어느 쪽인지 적는다.
// - 시행일 = cdm:resource_legal_date_entry-into-force(여러 개면 공포일 이후 가장 이른 날, 없으면 가장 이른 날, effectiveMulti).
// - 문서 종류 = 영어 제목 앞부분("Commission Implementing Regulation" 등, overseas-doc-kinds.ts 의 한국어 이름 표).
// - 원문 링크 = https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:<번호> (사람이 브라우저로 여는 주소. 우리 프로그램은 eur-lex 를 부르지 않는다:
//   2026-12-04 robots.txt 부터 HTTP 202 빈 응답 = 자동 요청 확인 화면으로 보여 멈춤).
// - 이용 조건: Commission Decision 2011/833/EU(상업·비상업 재사용 허용, 무료, 출처 표시·원뜻 왜곡 금지), 정본은 관보 전자판(Regulation (EU) No 216/2013).
// - 품목 찾기(제목만, 본문 검색 없음)는 overseas-check.ts(euTitleMatch, 규제 단어 TITLE_RULE_PATTERNS)가 한다.
// - 403·429·503 이거나 JSON 이 아닌 응답(사람 확인 화면일 수 있음)이면 SiteStopError 로 이 사이트만 멈춘다.

import { SiteStopError, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

export const EU_SPARQL = "https://publications.europa.eu/webapi/rdf/sparql";

/** 제목 앞부분 → 문서 종류 원문(긴 것부터) */
const KINDS = [
  "Commission Implementing Regulation",
  "Commission Delegated Regulation",
  "Commission Regulation",
  "Council Implementing Regulation",
  "Council Regulation",
  "Commission Implementing Decision",
  "Commission Delegated Decision",
  "Commission Decision",
  "Council Implementing Decision",
  "Council Decision",
  "Commission Delegated Directive",
  "Commission Directive",
  "Council Directive",
  "Regulation",
  "Directive",
  "Decision",
];

export function euKind(title: string): string {
  // 정정문(2026-12-04): "Corrigendum to Commission Regulation (EU) …" → 종류 "Corrigendum"(화면 "정정문")
  if (/^Corrigendum\b/i.test(title)) return "Corrigendum";
  return KINDS.find((k) => title.startsWith(k) && /^[\s(]/.test(title.slice(k.length, k.length + 1) || " ")) ?? "";
}

export function eurLexUrl(celex: string): string {
  return `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:${encodeURIComponent(celex)}`;
}

function query(since: string): string {
  const years = [...new Set([since.slice(0, 4), String(new Date().getUTCFullYear())])]
    .map((y) => `"${y}"^^xsd:gYear`)
    .join(" ");
  return `PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT ?celex ?date (SAMPLE(?pub) AS ?oj) (GROUP_CONCAT(DISTINCT STR(?f); separator=",") AS ?force) (SAMPLE(?t) AS ?title) WHERE {
  VALUES ?y { ${years} }
  ?work cdm:resource_legal_year ?y ;
        cdm:resource_legal_id_sector "3"^^xsd:string ;
        cdm:resource_legal_id_celex ?celex ;
        cdm:work_date_document ?date .
  OPTIONAL { ?work cdm:official-journal-act_date_publication ?pub }
  OPTIONAL { ?work cdm:resource_legal_date_entry-into-force ?f }
  FILTER((BOUND(?pub) && ?pub >= "${since}"^^xsd:date) || (!BOUND(?pub) && ?date >= "${since}"^^xsd:date))
  ?expr cdm:expression_belongs_to_work ?work ;
        cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> ;
        cdm:expression_title ?t .
} GROUP BY ?celex ?date LIMIT 10000`;
}

type Binding = Record<string, { value: string } | undefined>;

export function createEuCellarReal(): OverseasSiteAdapter {
  return {
    source: "eu-cellar",
    mode: "real",
    async listRecent(client: PoliteClient, since: string): Promise<OverseasDoc[]> {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error(`since 형식이 아닙니다: ${since}`);
      const url = `${EU_SPARQL}?query=${encodeURIComponent(query(since))}&format=${encodeURIComponent("application/sparql-results+json")}`;
      let res: Response;
      try {
        res = await client.fetch(url, { headers: { Accept: "application/sparql-results+json" } });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/HTTP (403|429|503)/.test(msg)) throw new SiteStopError(`EU 출판국이 요청을 막음(${msg})`);
        throw e;
      }
      const text = await res.text();
      if (!text.trim().startsWith("{")) throw new SiteStopError("EU 출판국 응답이 JSON 이 아님(사람 확인 화면일 수 있음)");
      const rows = (JSON.parse(text) as { results?: { bindings?: Binding[] } }).results?.bindings ?? [];
      const out: OverseasDoc[] = [];
      for (const b of rows) {
        const celex = b.celex?.value ?? "";
        if (!/^3\d{4}[RLD]/.test(celex)) continue; // 규칙·지침·결정만
        const title = (b.title?.value ?? "").replace(/\s+/g, " ").trim();
        const oj = b.oj?.value?.slice(0, 10) ?? null;
        const docDate = b.date?.value?.slice(0, 10) ?? null;
        const forces = (b.force?.value ?? "").split(",").map((x) => x.slice(0, 10)).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
        out.push({
          docKey: celex,
          title,
          docType: euKind(title),
          issuer: "",
          publishedOn: oj ?? docDate,
          dateBasis: oj ? "관보 게재일" : "문서일",
          // 시행일이 여러 개면 공포일 이후 가장 이른 날(소급 적용 날짜가 앞에 있는 문서가 있다), 없으면 가장 이른 날
          effectiveOn: forces.find((f) => f >= (oj ?? docDate ?? "")) ?? forces[0] ?? null,
          effectiveMulti: forces.length > 1,
          url: eurLexUrl(celex),
        });
      }
      return out;
    },
  };
}
