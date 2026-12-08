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
// - 품목 찾기는 overseas-check.ts(제목: euTitleMatch, 규제 단어 TITLE_RULE_PATTERNS)가 한다. 70단계부터 규제 단어로만 걸린 새 문서는
//   fetchActLines 로 본문 1번(하루 10건까지, readEuBodies·body-read.ts).
// - 403·429·503 이거나 JSON 이 아닌 응답(사람 확인 화면일 수 있음)이면 SiteStopError 로 이 사이트만 멈춘다.
// - CLP 부속서 VI 감시(2026-12-08, 68단계): clpAmendments = 2020 이후 CLP(32008R1272)를 고치는 법령(관계 amends, SPARQL 1번),
//   fetchActLines = 새 개정만 영어 본문 HTML 1번(publications.europa.eu/resource/celex/…, robots 허용). 맞추기·이미 본 CELEX 는 _lib/eu-clp.ts.

import { SiteStopError, plainText, type PoliteClient } from "../common";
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

/** CLP(Regulation (EC) No 1272/2008)를 고치는 법령(68단계): CELLAR 관계 cdm:resource_legal_amends_resource_legal, 2020-01-01 이후 문서 */
export const CLP_CELEX = "32008R1272";
const CLP_FROM = "2020-01-01";
function clpQuery(): string {
  return `PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT ?celex ?date (SAMPLE(?pub) AS ?oj) (GROUP_CONCAT(DISTINCT STR(?f); separator=",") AS ?force) (SAMPLE(?t) AS ?title) WHERE {
  ?target cdm:resource_legal_id_celex "${CLP_CELEX}"^^xsd:string .
  ?work cdm:resource_legal_amends_resource_legal ?target ;
        cdm:resource_legal_id_celex ?celex ;
        cdm:work_date_document ?date .
  FILTER(?date >= "${CLP_FROM}"^^xsd:date)
  OPTIONAL { ?work cdm:official-journal-act_date_publication ?pub }
  OPTIONAL { ?work cdm:resource_legal_date_entry-into-force ?f }
  OPTIONAL { ?expr cdm:expression_belongs_to_work ?work ;
        cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> ;
        cdm:expression_title ?t . }
} GROUP BY ?celex ?date LIMIT 1000`;
}

/** SPARQL 1번 → 결과 줄. 막힘(403·429·503)·JSON 이 아닌 응답은 SiteStopError */
async function sparql(client: PoliteClient, q: string): Promise<Binding[]> {
  const url = `${EU_SPARQL}?query=${encodeURIComponent(q)}&format=${encodeURIComponent("application/sparql-results+json")}`;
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
  return (JSON.parse(text) as { results?: { bindings?: Binding[] } }).results?.bindings ?? [];
}

/** SPARQL 결과 한 줄 → 문서 */
function docOf(b: Binding): OverseasDoc | null {
  const celex = b.celex?.value ?? "";
  if (!/^3\d{4}[RLD]/.test(celex)) return null; // 규칙·지침·결정만
  const title = (b.title?.value ?? "").replace(/\s+/g, " ").trim();
  const oj = b.oj?.value?.slice(0, 10) ?? null;
  const docDate = b.date?.value?.slice(0, 10) ?? null;
  const forces = (b.force?.value ?? "").split(",").map((x) => x.slice(0, 10)).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
  return {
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
  };
}

/** HTML → 글자 줄: 표 행(<tr>)은 칸을 " | " 로, 표 밖 문단(<p>)은 한 줄씩 */
export function actLines(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<tr\b[\s\S]*?<\/tr>|<p\b[\s\S]*?<\/p>/gi)) {
    const t = /^<tr/i.test(m[0])
      ? [...m[0].matchAll(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi)].map((c) => plainText(c[0])).join(" | ")
      : plainText(m[0]);
    if (t) out.push(t);
  }
  return out;
}

export function createEuCellarReal(): OverseasSiteAdapter {
  return {
    source: "eu-cellar",
    mode: "real",
    async listRecent(client: PoliteClient, since: string): Promise<OverseasDoc[]> {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error(`since 형식이 아닙니다: ${since}`);
      return (await sparql(client, query(since))).map(docOf).filter((d): d is OverseasDoc => d !== null);
    },
    async clpAmendments(client: PoliteClient): Promise<OverseasDoc[]> {
      return (await sparql(client, clpQuery())).map(docOf).filter((d): d is OverseasDoc => d !== null);
    },
    async fetchActLines(client: PoliteClient, celex: string): Promise<string[] | null> {
      // CELLAR 자원 주소(robots 허용 /resource/). eur-lex 는 자동 요청에 202 빈 응답이라 부르지 않는다
      const res = await client.fetch(`https://publications.europa.eu/resource/celex/${encodeURIComponent(celex)}`, {
        headers: { Accept: "application/xhtml+xml, text/html;q=0.9", "Accept-Language": "eng" },
      });
      if (!/html|xml/i.test(res.headers.get("content-type") ?? "")) return null;
      return actLines(await res.text());
    },
  };
}
