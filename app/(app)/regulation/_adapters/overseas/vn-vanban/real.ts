// 실제 구현: 베트남 정부 법령문서(https://vanban.chinhphu.vn/) 검색.
// 사이트 검색창(ASP.NET 폼)을 그대로 제출한다: 첫 화면을 한 번 받아 숨은 칸(__VIEWSTATE 등)과 쿠키를 읽고,
// 검색어마다 같은 주소로 POST(ctrl_191017_163$txtSearchKeyword, ctrl_191017_163$btnSearch). 로그인·캡차 없음.
// robots.txt "Allow: /". 사이트 규칙(우리 약속): 동시 2개까지.
// 결과 표(ctrl_191017_163_grvDocument) 한 줄: 문서 번호(span.code), 발행일(span.issued-date, dd/mm/yyyy),
// 요지(span.substract), 상세 주소 /?pageid=27160&docid=<번호>. 결과가 없으면 "Không có thông tin văn bản!".
// 결과는 최신 순으로 온다(2026-12-02 "hóa chất" 50건 확인). 앞 5건만 쓴다.
// 결과 표가 없는 응답이 가끔 온다(2026-12-02 3번째 시험 실행에서 품목 2개, 다시 보내면 정상) → 폼을 다시 받아 2번까지 다시 묻는다.

import { PER_ITEM_LIMIT, decodeHtml, plainText, type PoliteClient } from "../common";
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

export function createVnVanbanReal(): OverseasSiteAdapter {
  let form: Promise<FormState> | null = null;
  return {
    source: "vn-vanban",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery): Promise<OverseasDoc[]> {
      const docs = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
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
            for (const d of parseRows(await res.text()).slice(0, PER_ITEM_LIMIT)) if (!docs.has(d.docKey)) docs.set(d.docKey, d);
            break;
          } catch (e) {
            if (!(e instanceof NoGridError) || attempt >= GRID_RETRIES) throw e;
            form = null; // 폼(숨은 칸·쿠키)이 낡았을 수 있어 다시 받는다
            client.retries += 1;
          }
        }
      }
      return [...docs.values()].slice(0, PER_ITEM_LIMIT);
    },
  };
}
