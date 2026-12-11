// 대만 環境部化學物質管理署(cha.gov.tw)·環境部主管法規共用系統(oaout.moenv.gov.tw) 읽기(2026-12-10, 96단계). 사이트에 요청하지 않는 순수 함수만.
// - oaout 목록(/law/index.aspx?LawType=08 실질 법규·행정규칙, LawType=12 초안 예고): 표(序·資料日期·主旨 링크(관보·join.gov.tw)·法規類別), 최근 6개월.
// - oaout 법규 검색 결과(/law/LawResult.aspx): 표(序·日期·標題 링크 LawContent.aspx?id=·法規類別). 검색 화면을 거친 세션이 있어야 열린다.
// - cha 소식 목록(lp-91-1 독성·lp-492-1 관심): <li> 마다 제목 링크(cha cp- 또는 enews.moenv.gov.tw) + <time>. lp-91 의 날짜는 사이트 갱신일이라 쓰지 않는다.
// - cha 상세(cp-…): "資料發布日期：115-01-12" 가 실제 발표일. 첨부 이름.
// - 57종 식품안전 우려 화학물질(lp-338-1): 물질마다 표 1개(標題·英文名稱·分子式·CAS No.·管理現況·主要用途·誤用情形).
// - 개인·회사 처분 말이 있는 제목은 버린다(tw-customs 와 같은 거르기).

import { decodeHtml, plainText } from "../common";
import { isPersonalDisposition } from "../tw-customs/parse";

export const TW_CHA_BASE = "https://www.cha.gov.tw";
export const TW_OAOUT_BASE = "https://oaout.moenv.gov.tw";
export const CHA_TOXIC_NEWS = `${TW_CHA_BASE}/lp-91-1.html`;
export const CHA_CONCERN_NEWS = `${TW_CHA_BASE}/lp-492-1.html`;
export const CHA_FOOD_RISK = `${TW_CHA_BASE}/lp-338-1.html`;
export const OAOUT_RULES = `${TW_OAOUT_BASE}/law/index.aspx?LawType=08`;
export const OAOUT_DRAFTS = `${TW_OAOUT_BASE}/law/index.aspx?LawType=12`;
export const OAOUT_QUERY = `${TW_OAOUT_BASE}/law/LawQuery.aspx`;
/** 법규 검색 분류: 化學物質管理 > 毒性及關注化學物質管理 */
export const OAOUT_CHEM_CATEGORY = "2202";

const text = (h: string) => plainText(decodeHtml(h.replace(/<br\s*\/?>/gi, " / ")));

/** "115.12.09" / "115-12-09" / "1150427" → "2026-12-09" */
export function rocToIso(s: string | null | undefined): string | null {
  const m = String(s ?? "").match(/(\d{2,3})[.\-/](\d{1,2})[.\-/](\d{1,2})/) ?? String(s ?? "").match(/^(\d{3})(\d{2})(\d{2})$/);
  if (!m) return null;
  const mm = Number(m[2]);
  const dd = Number(m[3]);
  if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return null;
  return `${Number(m[1]) + 1911}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}
/** "2026-01-01" → "1150101" (oaout 검색 날짜) */
export const isoToRoc7 = (iso: string) => `${Number(iso.slice(0, 4)) - 1911}${iso.slice(5, 7)}${iso.slice(8, 10)}`;

/** oaout·cha 공고 한 줄(처분 제목은 만들지 않음) */
export type ChaNotice = {
  /** 열쇠: 관보 metaid·join.gov.tw metaId·LawContent id·소식 주소 */
  id: string;
  title: string;
  date: string | null;
  url: string;
  /** 초안 예고 기간(LawType=12) */
  commentFrom?: string | null;
  commentTo?: string | null;
};

function firstTableRows(html: string): string[] {
  const s = html.indexOf("<table");
  if (s < 0) return [];
  return [...html.slice(s, html.indexOf("</table>", s) + 8).matchAll(/<tr\b[\s\S]*?<\/tr>/gi)].map((m) => m[0]);
}
const idOf = (url: string) => url.match(/metai?d[=/](\d+)/i)?.[1] ?? url.match(/[?&]id=([A-Za-z0-9]+)/)?.[1] ?? url;

/** oaout 목록(LawType=08·12) → 줄. 표가 아니면 null */
export function parseOaoutList(html: string): ChaNotice[] | null {
  const rows = firstTableRows(html);
  if (!rows.length) return null;
  const out: ChaNotice[] = [];
  for (const r of rows) {
    const cells = [...r.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    const a = r.match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (cells.length < 3 || !a) continue;
    const title = text(a[2]);
    if (!title || isPersonalDisposition(title)) continue;
    const url = new URL(decodeHtml(a[1]), `${TW_OAOUT_BASE}/law/`).toString();
    const pre = text(cells[2]).match(/預告起迄日[：:]\s*([\d.]+)\s*[～~]\s*([\d.]+)/);
    out.push({ id: idOf(url), title, date: rocToIso(text(cells[1])), url, commentFrom: pre ? rocToIso(pre[1]) : null, commentTo: pre ? rocToIso(pre[2]) : null });
  }
  return out;
}

/** oaout 법규 검색 결과 → 줄(標題 링크 글자만, "原名稱" 줄은 뺌). 결과 화면이 아니면 null */
export function parseLawResult(html: string): ChaNotice[] | null {
  if (!/法規檢索結果/.test(html)) return null;
  const out: ChaNotice[] = [];
  for (const r of firstTableRows(html)) {
    const cells = [...r.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    const a = r.match(/<a\b[^>]*href="([^"]*LawContent\.aspx\?id=[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (cells.length < 3 || !a) continue;
    const title = text(a[2]);
    if (!title || isPersonalDisposition(title)) continue;
    const url = new URL(decodeHtml(a[1]), `${TW_OAOUT_BASE}/law/`).toString();
    out.push({ id: idOf(url), title, date: rocToIso(text(cells[1])), url });
  }
  return out;
}

/** cha 소식 목록(lp-91·lp-492) → 줄. listDate = 목록의 <time>(lp-91 은 사이트 갱신일이라 믿지 않음) */
export function parseChaNews(html: string): (ChaNotice & { listDate: string | null })[] | null {
  const sec = html.match(/<section class="list01"[\s\S]*?<\/ul>/i)?.[0];
  if (!sec) return null;
  const out: (ChaNotice & { listDate: string | null })[] = [];
  for (const m of sec.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
    const a = m[1].match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    const title = text(a[2]);
    if (!title || isPersonalDisposition(title)) continue;
    const url = new URL(decodeHtml(a[1]), `${TW_CHA_BASE}/`).toString();
    out.push({ id: url, title, date: null, url, listDate: rocToIso(m[1].match(/<time[^>]*datetime="([^"]+)"/)?.[1]) });
  }
  return out;
}
/** cha 상세가 이 사이트의 cp- 화면인지(다른 사이트 소식은 열지 않음) */
export const isChaDetail = (url: string) => /^https:\/\/www\.cha\.gov\.tw\/cp-\d+-[\w-]+\.html$/.test(url);

/** cha 상세 → 실제 발표일·첨부 이름 */
export function parseChaDetail(html: string): { publishedOn: string | null; attachments: string[] } {
  const t = plainText(html);
  return {
    publishedOn: rocToIso(t.match(/資料發布日期[：:]\s*([\d-]+)/)?.[1]),
    attachments: [...html.matchAll(/<a\b[^>]*href="[^"]*dl-[^"]+"[^>]*>([^<]+)<\/a>/gi)].map((m) => text(m[1])).filter(Boolean),
  };
}

/** 57종 식품안전 우려 화학물질 한 줄 */
export type FoodRiskRow = { title: string; english: string; cas: string[]; management: string; use: string; misuse: string };
export function parseFoodRiskList(html: string): FoodRiskRow[] | null {
  const out: FoodRiskRow[] = [];
  for (const m of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const kv = Object.fromEntries(
      [...m[0].matchAll(/<tr\b[\s\S]*?<\/tr>/gi)]
        .map((r) => [...r[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => text(c[1])))
        .filter((c) => c.length >= 2)
        .map((c) => [c[0], c[1]]),
    );
    if (!kv["標題"] || !("CAS No." in kv)) continue;
    out.push({
      title: kv["標題"],
      english: kv["英文名稱"] ?? "",
      cas: [...new Set(String(kv["CAS No."]).match(/\d{2,7}-\d{2}-\d/g) ?? [])],
      management: kv["管理現況"] ?? "",
      use: kv["主要用途"] ?? "",
      misuse: kv["誤用情形"] ?? "",
    });
  }
  return out.length ? out : null;
}

/** ASP.NET 양식 숨은 값(법규 검색 POST) */
export const hiddenFields = (html: string): Record<string, string> =>
  Object.fromEntries([...html.matchAll(/<input[^>]*type="hidden"[^>]*name="([^"]+)"[^>]*value="([^"]*)"/g)].map((m) => [m[1], decodeHtml(m[2])]));
