// 실제 구현: 인도 화학석유화학부(Department of Chemicals and Petrochemicals) QCO(품질관리명령) 공고 목록(2026-12-04, 25단계).
// 목록 주소 https://chemicals.gov.in/petrochemicals-bis-standard 한 장(화학 + 석유화학, 쪽 나눔 없음, 2026-12-04 153줄).
//   화학만 있는 /chemicals-bis-standard(65줄)는 이 목록에 다 들어 있어 부르지 않는다.
// - 하루 1번 요청(목록 한 장). 서버가 그린 표(table tbody tr): 번호 · 제목 · 게시일(dd-mm-yyyy) · PDF 링크(/sites/default/files/notification/….pdf).
// - 문서 구분 값(docKey) = PDF 경로. 원문 링크 = PDF 주소.
// - 공포일: 제목에 "published in the Gazette of India on 11.03.2025"처럼 관보 날짜가 있으면 그 날짜, 없으면 게시일(gazetteDateOf).
// - 연도와 상관없이 목록 전부를 돌려준다(since 를 쓰지 않음, SiteInfo.allYears). 우리 품목에 걸리는 줄만 저장된다.
// - robots.txt: 2026-12-04 우리 User-Agent 로 403(읽을 수 없음). 목록 페이지는 200. 이용 조건: 사이트 "Website Policies" 저작권 항목
//   "정확히 옮기고 출처를 눈에 띄게 밝히면 허락 없이 무료로 다시 실을 수 있음"(2026-12-04 담당자 확인). 제목·날짜·링크만 쓴다.
// - 403·503 이거나 목록 표가 없는 화면(사람 확인 화면일 수 있음)이면 SiteStopError 로 이 사이트만 멈춘다.

import { SiteStopError, decodeHtml, plainText, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

export const IN_DCPC_LIST = "https://chemicals.gov.in/petrochemicals-bis-standard";
const BASE = "https://chemicals.gov.in";

/** dd-mm-yyyy(또는 dd.mm.yyyy) → YYYY-MM-DD. 날짜가 아니면 null */
function ymd(d: string, m: string, y: string): string | null {
  const dd = Number(d), mm = Number(m);
  if (!(dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12)) return null;
  return `${y}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** 제목에 적힌 관보 게재일("published in (the) Gazette (of India) on 15.06.2021"). 없으면 null */
export function gazetteDateOf(title: string): string | null {
  const m = title.match(/published\s+in\s+(?:the\s+)?Gazette(?:\s+of\s+India)?\s+on\s+(\d{1,2})[./-](\d{1,2})[./-](\d{4})/i);
  return m ? ymd(m[1], m[2], m[3]) : null;
}

/** PDF 경로의 파일 이름(주소 글자 풀기, "%2520"처럼 두 번 바뀐 것도). 예: ".../Extension_of_Methylene_Chloride.pdf" → "Extension_of_Methylene_Chloride.pdf" */
export function fileNameOf(path: string): string {
  let name = path.split("/").pop() ?? "";
  for (let i = 0; i < 2; i++) {
    try {
      name = decodeURIComponent(name);
    } catch {
      break;
    }
  }
  return name.slice(0, 200);
}

/** 목록 HTML → 줄. 표가 없으면 null(사람 확인 화면 등) */
export function parseInList(html: string): OverseasDoc[] | null {
  const body = html.match(/<tbody[\s\S]*?<\/tbody>/i)?.[0];
  if (!body) return null;
  const out: OverseasDoc[] = [];
  for (const tr of body.split(/<tr[\s>]/i).slice(1)) {
    const tds = tr.match(/<td[\s\S]*?<\/td>/gi) ?? [];
    if (tds.length < 4) continue;
    const title = plainText(tds[1]).trim();
    const posted = plainText(tds[2]).trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    const href = decodeHtml(tds[3].match(/href="([^"]+)"/i)?.[1] ?? "");
    if (!title || !href) continue;
    const path = href.startsWith("http") ? new URL(href).pathname : href;
    const postedOn = posted ? ymd(posted[1], posted[2], posted[3]) : null;
    out.push({
      docKey: path,
      title,
      // 문서 종류는 제목 말과 PDF 파일 이름으로 나눈다(overseas-doc-kinds.ts indiaKind). doc_type 칸에는 PDF 파일 이름을 둔다(화면에 보이지 않음)
      docType: fileNameOf(path),
      issuer: "Department of Chemicals and Petrochemicals",
      publishedOn: gazetteDateOf(title) ?? postedOn,
      effectiveOn: null, // 목록에 없음(PDF 본문 시행일 읽기는 시험만 함, regulation.md)
      url: new URL(path, BASE).href,
    });
  }
  return out;
}

export function createInDcpcReal(): OverseasSiteAdapter {
  return {
    source: "in-dcpc",
    mode: "real",
    async listRecent(client: PoliteClient): Promise<OverseasDoc[]> {
      const res = await client.fetch(IN_DCPC_LIST, { headers: { Accept: "text/html" } }, [403, 503]);
      if (res.status === 403 || res.status === 503) throw new SiteStopError(`인도 목록 HTTP ${res.status}: 이 사이트만 멈춤`);
      const docs = parseInList(await res.text());
      if (!docs) throw new SiteStopError("인도 목록 표가 없는 화면(사람 확인 화면일 수 있음): 이 사이트만 멈춤");
      return docs;
    },
  };
}
