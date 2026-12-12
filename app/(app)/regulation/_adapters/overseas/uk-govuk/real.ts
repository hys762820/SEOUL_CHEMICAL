// 실제 구현: 영국 정부 GOV.UK search API(기관 안내·규정, Open Government Licence v3.0).
// GET https://www.gov.uk/api/search.json?q="<영어 이름>"&count=100&start=0&fields=…&filter_public_timestamp=from:<since>
// robots.txt 는 /search/all* 와 /*/print 만 막는다(이 API 주소는 허용, 2026-12-06 45단계 확인). 요청 사이 1초.
// 따옴표 검색은 본문까지 찾아서 잡음이 크다(이민 국가 안내·백신 안내 등). 45단계 dry-run 의 두 단계 거르기를 그대로 쓴다:
//   1. 넣을 문서 종류(format): GOVUK_KEEP_FORMATS. 나머지(transparency, medical_safety_alert, research, hmrc_manual_section, press_release,
//      통계·판결류, form, foi_release …)는 뺀다.
//   2. 제목·요약(description)에 그 품목 이름이 있거나, 제목이 주제어(GOVUK_TOPIC: 전구물질·독극물·폭발물·CBAM·식품첨가물 목록·관세 유예).
//   2026-01-01 이후 검색 307줄(문서 203개) → 44줄(문서 17개).
// public_timestamp 는 처음 발행일이 아니라 마지막 수정일이다(화면 "최종 수정", overseas-dates.ts). 최초 게시일은 문서마다 Content API 로 한 번 묻는다. 시행일은 주지 않는다(null).
// 문서 번호(docKey) = 주소 경로(/government/publications/…).

import type { PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const API = "https://www.gov.uk/api/search.json";
const HOME = "https://www.gov.uk";
const PAGE = 100;
/** 한 이름에서 넘길 쪽 수 상한(45단계: 가장 많은 이름도 38건) */
const MAX_PAGES = 3;
const FIELDS = ["title", "link", "public_timestamp", "format", "organisations", "description"];

/** 넣을 문서 종류(45단계 dry-run 표) */
export const GOVUK_KEEP_FORMATS: ReadonlySet<string> = new Set([
  "regulation",
  "statutory_guidance",
  "detailed_guide",
  "guidance",
  "notice",
  "open_consultation",
  "closed_consultation",
  "consultation_outcome",
  "ukhsa_chemical_hazard",
  "policy_paper",
  "document_collection",
  "impact_assessment",
]);

/** 제목 주제어: 이름이 본문에만 있어도 이 주제면 남긴다 */
export const GOVUK_TOPIC = /precursor|poison|explosive|carbon border|\bCBAM\b|additives? and E numbers|food additives|duty suspension|tariff quota|cost of living tariff/i;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 두 단계 거르기. 남기면 이유, 빼면 null */
export function govukKeep(r: { format: string; title: string; description: string }, term: string): string | null {
  if (!GOVUK_KEEP_FORMATS.has(r.format)) return null;
  if (new RegExp(escapeRe(term), "i").test(`${r.title} ${r.description}`)) return "name";
  if (GOVUK_TOPIC.test(r.title)) return "topic";
  return null;
}

type Result = { title?: string; link?: string; public_timestamp?: string; format?: string; description?: string; organisations?: { acronym?: string; title?: string }[] };

export function createUkGovukReal(): OverseasSiteAdapter {
  return {
    source: "uk-govuk",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]> {
      const out = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
        for (let page = 0; page < MAX_PAGES; page++) {
          const params = new URLSearchParams({ q: `"${term}"`, count: String(PAGE), start: String(page * PAGE), filter_public_timestamp: `from:${since}` });
          for (const f of FIELDS) params.append("fields", f);
          const res = await client.fetch(`${API}?${params}`, { headers: { Accept: "application/json" } });
          const j = (await res.json()) as { total?: number; results?: Result[] };
          if (!Array.isArray(j.results)) throw new Error("응답 모양이 다릅니다(results 없음)");
          for (const r of j.results) {
            const title = String(r.title ?? "").trim();
            const link = String(r.link ?? "");
            if (!title || !link.startsWith("/")) continue;
            const format = String(r.format ?? "");
            if (!govukKeep({ format, title, description: String(r.description ?? "") }, term)) continue;
            const published = /^\d{4}-\d{2}-\d{2}/.test(r.public_timestamp ?? "") ? r.public_timestamp!.slice(0, 10) : null;
            out.set(link, {
              docKey: link,
              title,
              docType: format,
              issuer: (r.organisations ?? []).map((o) => o.acronym || o.title || "").filter(Boolean).join(", "),
              publishedOn: published,
              effectiveOn: null, // 시행일을 주지 않는다
              url: HOME + link,
            });
          }
          if ((page + 1) * PAGE >= Number(j.total ?? 0)) break;
        }
      }
      return [...out.values()];
    },
    /** 공식 Content API 의 first_published_at(영국 날짜). 검색 API 에는 이 칸이 없다(2026-12-12 확인) */
    async fetchFirstPublished(client: PoliteClient, doc: { docKey: string }): Promise<string | null> {
      const res = await client.fetch(`${HOME}/api/content${doc.docKey}`, { headers: { Accept: "application/json" } });
      const j = (await res.json()) as { first_published_at?: string | null };
      return /^\d{4}-\d{2}-\d{2}/.test(j.first_published_at ?? "") ? j.first_published_at!.slice(0, 10) : null;
    },
  };
}
