// 대만 財政部關務署(web.customs.gov.tw) 읽기(2026-12-10, 94단계). 사이트에 요청하지 않는 순수 함수만 둔다.
// - 개인·회사 처분(공시송달·처분·등록 취소·회사 이름 등)은 읽자마자 버린다: 여기서 돌려주는 목록에 들어가지 않고 개수도 세지 않는다.
// - 반덤핑·상계관세 /multiplehtml/717: 목차 표(제목·發布日期·/singlehtml/717?cntId=…). 표 4개:
//   현행 부과(涉案產品·涉案國家·稅率·課徵期間·相關公告), 조사 중·근년 사건(표 앞 <p> 제목 = 물품, 칸 = 涉案國家·公告日期·摘要·備註).
//   표의 summary 속성은 여러 표에 같은 글자가 복사돼 있어 쓰지 않는다(담당자 결정). HS 번호는 표에 없다(원문 공고 PDF 는 /download/ = robots 금지).
// - 업무 공고 /multiplehtml/698: 표(序號·來源·標題·發布日期), 쪽 넘김·검색은 form1 POST(csrfToken).
// - 법규 예고 의견 종합 회신 /multiplehtml/2827: 표(序號·標題·發布日期).

import { decodeHtml, plainText } from "../common";

export const TW_CUSTOMS_BASE = "https://web.customs.gov.tw";
export const TWC_AD_INDEX = `${TW_CUSTOMS_BASE}/multiplehtml/717`;
export const TWC_NOTICES = `${TW_CUSTOMS_BASE}/multiplehtml/698`;
export const TWC_DRAFTS = `${TW_CUSTOMS_BASE}/multiplehtml/2827`;

/**
 * 개인·회사 처분 거르기(담당자 결정 2026-12-10). 제목을 출력·로그·임시 파일·DB 에 쓰기 전에 이 말이 있으면 버린다.
 * "廢止"는 증명·등록·자격과 같이 있을 때만(규칙 폐지 초안은 남김).
 */
export const PERSONAL_DISPOSITION =
  /公示送達|送達|處分|裁處|罰鍰|註銷|撤銷|證照|有限公司|股份有限公司|商行|企業社|行號|催繳|欠稅|移送執行|強制執行|義務人|受處分人|沒入|拍賣|標售|變賣|招領|查扣|停業|廢止.{0,20}(登記|資格)/;
export const isPersonalDisposition = (title: string) => PERSONAL_DISPOSITION.test(title);

const cellText = (h: string) => plainText(decodeHtml(h.replace(/<br\s*\/?>/gi, " ").replace(/<\/p>/gi, " ")));
const absUrl = (href: string) => new URL(decodeHtml(href), TW_CUSTOMS_BASE).toString();

/** "115.12.7" / "114.07.3" / "115年12月7日" → "2026-12-07" */
export function rocToIso(s: string): string | null {
  const m = s.match(/(\d{2,3})\s*[.\/年]\s*(\d{1,2})\s*[.\/月]\s*(\d{1,2})/);
  if (!m) return null;
  const mm = Number(m[2]);
  const dd = Number(m[3]);
  if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return null;
  return `${Number(m[1]) + 1911}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}
const isDateCell = (s: string) => /^\d{2,3}\.\d{1,2}\.\d{1,2}$/.test(s.trim());

/** 첫 표의 줄(머리 줄 뺌) → 칸 글자 + 첫 링크 */
function tableRows(html: string): { cells: string[]; href: string | null }[] {
  const s = html.indexOf("<table");
  if (s < 0) return [];
  const tb = html.slice(s, html.indexOf("</table>", s) + 8);
  return [...tb.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)]
    .map((m) => ({ cells: [...m[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => cellText(c[1])), href: m[0].match(/href=["']([^"']+)["']/i)?.[1] ?? null }))
    .filter((r) => r.cells.length);
}

/** 반덤핑 목차: 표 4개 등의 제목·發布日期·주소. 목차가 아니면 null */
export type TwcIndexRow = { title: string; date: string | null; cntId: string; url: string };
export function parseAdIndex(html: string): TwcIndexRow[] | null {
  const rows = tableRows(html)
    .filter((r) => r.href && /cntId=/.test(r.href))
    .map((r) => ({ title: r.cells[1] ?? "", date: r.cells.at(-1)?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? null, cntId: decodeHtml(r.href!).match(/cntId=([^&]+)/)?.[1] ?? "", url: absUrl(r.href!) }));
  return rows.length ? rows : null;
}
/** 목차 줄 → 표 종류 */
export type TwcTable = "current" | "investigating-ad" | "recent-ad" | "recent-cvd";
export function adTableOf(title: string): TwcTable | null {
  if (/現行課徵/.test(title)) return "current";
  if (/調查中/.test(title) && /反傾銷/.test(title)) return "investigating-ad";
  if (/近年調查/.test(title) && /反傾銷/.test(title)) return "recent-ad";
  if (/近年調查/.test(title) && /平衡稅/.test(title)) return "recent-cvd";
  return null;
}

/** 현행 부과 표 한 줄 */
export type TwcCurrent = { goods: string; countries: string[]; rate: string; startOn: string | null; endOn: string | null; period: string; notice: string };
const splitCountries = (s: string) => [...new Set(s.split(/[\s\/、,，]+/).map((x) => x.trim()).filter(Boolean))];
const noticeNo = (s: string) => s.match(/台財關字第\s*\d+\s*號/)?.[0]?.replace(/\s+/g, "") ?? "";
export function parseCurrent(html: string): TwcCurrent[] {
  return tableRows(html)
    .filter((r) => r.cells.length >= 4)
    .map((r) => {
      const [a, b] = r.cells[3].split(/[~～]/);
      return {
        goods: r.cells[0],
        countries: splitCountries(r.cells[1]),
        rate: r.cells[2].replace(/\s+/g, ""),
        startOn: rocToIso(a ?? ""),
        endOn: rocToIso(b ?? ""),
        period: r.cells[3],
        notice: noticeNo(r.cells[4] ?? ""),
      };
    });
}

/** 조사 중·근년 사건 하나: 물품(표 앞 제목), 대상국, 공고(날짜·내용·번호) 최신 먼저 */
export type TwcEvent = { date: string; summary: string; notice: string };
export type TwcCase = { goods: string; countries: string[]; events: TwcEvent[] };
/** 회사 이름이 든 단계 글 대신 쓰는 말 */
export const COMPANY_EVENT = "회사별 내용(원문에서 확인)";
export function parseCases(html: string): TwcCase[] {
  const out: TwcCase[] = [];
  const start = Math.max(0, html.indexOf("<article"));
  let at = start;
  for (;;) {
    const s = html.indexOf("<table", at);
    if (s < 0) break;
    const e = html.indexOf("</table>", s);
    if (e < 0) break;
    // 물품 이름: 표 안 <caption>(상계관세 표), 없으면 앞 표 끝(또는 <article>)과 이 표 사이의 마지막 글자 있는 <p>(반덤핑 표). summary 속성은 쓰지 않음
    const tb = html.slice(s, e);
    const caption = cellText(tb.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i)?.[1] ?? "");
    const before = html.slice(at, s);
    const ps = [...before.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => cellText(m[1])).filter((t) => t && t !== " ");
    const goods = caption || (ps.at(-1) ?? "");
    const cells = [...tb.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => cellText(c[1]));
    const firstDate = cells.findIndex(isDateCell);
    const countries = splitCountries(cells.slice(0, Math.max(0, firstDate)).join(" "));
    const events: TwcEvent[] = [];
    for (let i = firstDate; i >= 0 && i < cells.length; i++) {
      if (!isDateCell(cells[i])) continue;
      const raw = cells[i + 1] && !isDateCell(cells[i + 1]) ? cells[i + 1] : "";
      // 회사 이름·처분이 든 단계 글(회사별 세율 등)은 글자를 남기지 않는다
      const summary = isPersonalDisposition(raw) || /公司|廠商名稱/.test(raw) ? COMPANY_EVENT : raw;
      let notice = noticeNo(raw);
      for (let j = i + 2; !notice && j < cells.length && !isDateCell(cells[j]); j++) notice = noticeNo(cells[j]);
      events.push({ date: rocToIso(cells[i])!, summary, notice });
    }
    if (goods && events.length) out.push({ goods, countries, events: events.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0)) });
    at = e + 8;
  }
  return out;
}

/** 공고·회신 목록 한 줄(개인·회사 처분 뺌) */
export type TwcListRow = { id: string; title: string; unit: string; date: string | null; url: string };
/**
 * 업무 공고(來源 칸 있음)·회신 목록(없음) 표 → 줄 + 전체 쪽 수. 개인·회사 처분은 버린다.
 * oldestDate = 버리기 전 그 쪽 모든 줄의 發布日期 중 가장 이른 날(쪽 넘김 판단용, 2026-12-10 담당자 결정). 날짜만 남기고 처분 줄의 제목·번호는 남기지 않는다.
 */
export function parseList(html: string): { rows: TwcListRow[]; pages: number; total: number; oldestDate: string | null } {
  const info = plainText(html).match(/總共\s*(\d+)\s*頁[，,]\s*(\d+)\s*筆/);
  const rows: TwcListRow[] = [];
  let oldestDate: string | null = null;
  for (const r of tableRows(html)) {
    if (!r.href) continue;
    const date = r.cells.at(-1)?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
    if (date && (!oldestDate || date < oldestDate)) oldestDate = date; // 처분 줄도 날짜만
    const withUnit = r.cells.length >= 4;
    const title = (withUnit ? r.cells[2] : r.cells[1]) ?? "";
    if (!title || isPersonalDisposition(title)) continue;
    const url = absUrl(r.href);
    rows.push({ id: url.match(/cntId=([^&]+)/)?.[1] ?? url, title, unit: withUnit ? r.cells[1] : "", date, url });
  }
  return { rows, pages: Number(info?.[1] ?? 1), total: Number(info?.[2] ?? rows.length), oldestDate };
}

/** form1 의 csrfToken(업무 공고 쪽 넘김·검색 POST 에 필요) */
export const csrfOf = (html: string) => html.match(/name="csrfToken"[^>]*value="([^"]+)"/)?.[1] ?? html.match(/value="([^"]+)"[^>]*name="csrfToken"/)?.[1] ?? null;

/** 제목 속 HS 번호("2836.20", "2836.20.00.00-1") → 비교용 "2836.20" 꼴 */
export function hsInText(text: string): string[] {
  return [...new Set([...text.matchAll(/(?<!\d)(\d{4})\.(\d{2})(?:\.\d{2}){0,2}(?:-\d)?(?!\d)/g)].map((m) => `${m[1]}.${m[2]}`))];
}
