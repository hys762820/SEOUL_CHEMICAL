// 실제 구현: 베트남 정부 법령문서(https://vanban.chinhphu.vn/) 검색.
// 사이트 검색창(ASP.NET 폼)을 그대로 제출한다: 첫 화면을 한 번 받아 숨은 칸(__VIEWSTATE 등)과 쿠키를 읽고,
// 검색어마다 같은 주소로 POST(ctrl_191017_163$txtSearchKeyword, ctrl_191017_163$btnSearch). 로그인·캡차 없음.
// robots.txt "Allow: /". 동시 요청 없이 하나씩(2026-12-03, 전에는 동시 2개).
// 결과 표(ctrl_191017_163_grvDocument) 한 줄: 문서 번호(span.code), 발행일(span.issued-date, dd/mm/yyyy),
// 요지(span.substract), 상세 주소 /?pageid=27160&docid=<번호>. 결과가 없으면 "Không có thông tin văn bản!".
// 결과는 최신 순으로 온다(2026-12-02 "hóa chất" 50건 확인). 첫 쪽에서 발행일 since 이후 줄만 쓴다.
// 다음 쪽(폼 postback)은 넘기지 않는다: 2026-12-03 확인에서 우리 품목 이름 검색은 23개 중 22개가 0줄, 1개가 1줄(2014년)이라 첫 쪽으로 충분하다.
//   베트남어 이름 표기를 보완해 결과가 많아지면 쪽 넘기기를 더해야 한다(regulation.md "남은 일").
// 사이트 검색은 성조·모음 표시를 무시하고 글자 일부도 맞춘다("urê" 검색에 "Sinosure" 제목이 걸림, 2026-12-04 확인).
//   그래서 받은 줄은 제목에 검색어가 단어 단위로 있을 때만 남긴다(viTitleHas: 표시 무시, đ→d). 표시만 다른 검색어는 한 번만 묻는다.
// 통합본(VBHN, văn bản hợp nhất: 여러 개정을 합친 글)은 남기지 않는다(2026-12-04 담당자 결정). 문서 번호(span.code)에 "VBHN"이 있으면 뺀다.
//   원문(시행령·시행규칙)과 내용이 겹치고 시행일 칸이 비어 있다.
// 시행일(fetchEffective, 2026-12-04): 상세 화면(/?pageid=27160&docid=…) 정보 표의 "Ngày có hiệu lực" 칸(dd-mm-yyyy).
//   칸이 없거나 비면 null(화면 "-"). 첨부 PDF 는 스캔 이미지가 많아(2026-12-04 시험 5건 중 4건) 읽지 않는다.
//   vbpl.vn 본문 문장과 대조한 2건(428·432/2026/NĐ-CP)은 날짜가 같았다.
// 결과 표가 없는 응답이 가끔 온다(2026-12-02 3번째 시험 실행에서 품목 2개, 다시 보내면 정상) → 폼을 다시 받아 2번까지 다시 묻는다.

import { decodeHtml, foldVi, plainText, viTitleHas, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const HOME = "https://vanban.chinhphu.vn/";
const P = "ctrl_191017_163";

type FormState = { fields: URLSearchParams; cookie: string };

async function loadForm(client: PoliteClient): Promise<FormState> {
  const res = await client.fetch(HOME);
  const html = await res.text();
  const fields = new URLSearchParams();
  for (const m of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = m[0].match(/name="([^"]+)"/)?.[1];
    if (name) fields.set(name, decodeHtml(m[0].match(/value="([^"]*)"/)?.[1] ?? ""));
  }
  for (const m of html.matchAll(/<select name="([^"]+)"[\s\S]*?<\/select>/g)) {
    fields.set(m[1], m[0].match(/<option[^>]*selected[^>]*value="([^"]*)"/)?.[1] ?? "");
  }
  if (!fields.has("__VIEWSTATE") || !html.includes(`${P}_txtSearchKeyword`)) throw new Error("검색 폼 모양이 다릅니다");
  const cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  return { fields, cookie };
}

/** 결과 표가 없는 응답(2026-12-02 시험 실행에서 한 번, 다시 보내면 정상). 검색 폼을 다시 받아 다시 시도한다. */
class NoGridError extends Error {}

/** 결과 표가 없으면 폼을 다시 받아 다시 묻는 횟수(요청 상한에 같이 센다) */
const GRID_RETRIES = 2;

function parseRows(html: string): OverseasDoc[] {
  const grid = html.match(new RegExp(`id="${P}_grvDocument"[\\s\\S]*?</table>`))?.[0];
  if (!grid) {
    const title = plainText(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").slice(0, 60);
    throw new NoGridError(`결과 표를 찾지 못함(화면 제목 "${title}", ${html.length}자)`);
  }
  const out: OverseasDoc[] = [];
  for (const tr of grid.split(/<tr[\s>]/).slice(1)) {
    const docid = tr.match(/docid=(\d+)/)?.[1];
    const title = tr.match(/<span class="substract">([\s\S]*?)<\/span>/)?.[1];
    if (!docid || !title) continue;
    const code = plainText(tr.match(/<span class="code">([\s\S]*?)<\/span>/)?.[1] ?? "");
    const d = tr.match(/<span class="issued-date">\s*(\d{2})\/(\d{2})\/(\d{4})/);
    out.push({
      docKey: docid,
      title: plainText(title),
      docType: code,
      issuer: "",
      publishedOn: d ? `${d[3]}-${d[2]}-${d[1]}` : null,
      url: `${HOME}?pageid=27160&docid=${docid}`,
    });
  }
  return out;
}

/** 상세 화면 정보 표의 "Ngày có hiệu lực" 칸 → YYYY-MM-DD. 칸이 없거나 날짜가 아니면 null */
export function parseEffective(html: string): string | null {
  const row = html.match(/<tr[^>]*>\s*<td[^>]*>\s*Ngày có hiệu lực\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i)?.[1];
  const d = row ? plainText(row).match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/) : null;
  return d ? `${d[3]}-${d[2]}-${d[1]}` : null;
}

/** 통합본(VBHN)인지: 문서 번호에 "VBHN"이 있으면(예: "60/VBHN-TT-BCT", "35/VBHN-VPQH") */
export function isConsolidated(docType: string): boolean {
  return /VBHN/i.test(docType);
}

// 시행일 대조에만 사용. 일반 품목 검색은 기존 제목 일치 조건을 유지한다.
export function createVnVanbanReal(byNumber = false): OverseasSiteAdapter {
  let form: Promise<FormState> | null = null;
  return {
    source: "vn-vanban",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]> {
      const docs = new Map<string, OverseasDoc>();
      const asked = new Set<string>();
      for (const term of q.terms) {
        if (asked.has(foldVi(term))) continue; // 표시만 다른 검색어는 사이트 결과가 같다
        asked.add(foldVi(term));
        for (let attempt = 0; ; attempt++) {
          form ??= loadForm(client);
          const state = await form.catch((e) => {
            form = null;
            throw e;
          });
          const body = new URLSearchParams(state.fields);
          body.set(`${P}$txtSearchKeyword`, term);
          body.set(`${P}$btnSearch`, "Tìm kiếm");
          const res = await client.fetch(HOME, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", ...(state.cookie ? { Cookie: state.cookie } : {}) },
            body,
          });
          try {
            for (const d of parseRows(await res.text())) {
              // 제목에 검색어가 단어 단위로 있을 때만(사이트 검색은 글자 일부도 맞춘다)
              // 통합본(VBHN)은 뺀다
              if (d.publishedOn && d.publishedOn >= since && !docs.has(d.docKey) && !isConsolidated(d.docType) && (byNumber ? d.docType.trim().toUpperCase() === term.toUpperCase() : viTitleHas(d.title, term))) docs.set(d.docKey, d);
            }
            break;
          } catch (e) {
            if (!(e instanceof NoGridError) || attempt >= GRID_RETRIES) throw e;
            form = null; // 폼(숨은 칸·쿠키)이 낡았을 수 있어 다시 받는다
            client.retries += 1;
          }
        }
      }
      return [...docs.values()];
    },
    async fetchEffective(client: PoliteClient, doc: { url: string }): Promise<string | null> {
      const res = await client.fetch(doc.url);
      return parseEffective(await res.text());
    },
  };
}
