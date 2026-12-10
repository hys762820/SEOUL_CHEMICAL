// 대만 經濟部國際貿易署(trade.gov.tw) 공고 읽기(2026-12-10, 93단계). 사이트에 요청하지 않는 순수 함수만 둔다.
// - 公示送達(공시송달)은 개인·회사 이름과 주소가 나오는 개인 정보라 읽자마자 버린다: 여기서 돌려주는 목록에 들어가지 않고 개수도 세지 않는다.
// - RSS(/RSS/List.aspx?nodeID=39): item 마다 title·link·description(본문 앞부분: 發文日期·發文字號·主旨)·pubDate.
// - 목록 데이터(/App_Ashx/getDataByNodeid.ashx): JSON {Count, Type, Html}, Html 의 <tr> 한 줄 = 날짜 + 제목 링크(한 쪽 10줄).
// - 상세(/Pages/Detail.aspx): div#paragraph 본문, 첨부 = /App_Ashx/File.ashx?FileID=… (title 속성 = 파일 이름).
// - 첨부 貨品變更明細表 PDF 글자: "0301.92.20.10-9 品名 原列 改列" 줄. 여기서는 CCC 번호만 꺼낸다(PDF 내용은 저장하지 않음).

import { decodeHtml, plainText } from "../common";

export const TW_TRADE_BASE = "https://www.trade.gov.tw";
export const TW_TRADE_NODE = "39";
export const TW_TRADE_RSS = `${TW_TRADE_BASE}/RSS/List.aspx?nodeID=${TW_TRADE_NODE}`;
export const TW_TRADE_LIST = `${TW_TRADE_BASE}/App_Ashx/getDataByNodeid.ashx`;

/** 공고 한 줄. 公示送達은 만들지 않는다 */
export type TwNotice = {
  pid: string;
  title: string;
  /** https://www.trade.gov.tw/Pages/Detail.aspx?nodeid=39&pid=… (꼬리 조건 뺌) */
  url: string;
  /** 게시 날짜(타이베이 날짜, RSS pubDate·목록 날짜) */
  date: string | null;
  /** 본문 앞부분(RSS description 글자). 목록 데이터에는 없음("") */
  body: string;
};
export type TwAttachment = { name: string; url: string };
export type TwDetail = { body: string; issuedOn: string | null; docNo: string | null; issuer: string | null; attachments: TwAttachment[] };

/** 公示送達: 제목이나 본문에 있으면 버린다 */
const SERVE = /公示送達/;
export const isServiceByPublication = (title: string, body = "") => SERVE.test(title) || SERVE.test(body);

export const detailUrl = (pid: string) => `${TW_TRADE_BASE}/Pages/Detail.aspx?nodeid=${TW_TRADE_NODE}&pid=${pid}`;
const pidOf = (href: string) => decodeHtml(href).match(/[?&]pid=(\d+)/i)?.[1] ?? null;

const taipeiDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" });

/** "中華民國115年12月1日" → "2026-12-01" */
export function rocDate(s: string): string | null {
  const m = s.match(/(?:中華)?民國\s*(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (!m) return null;
  const mm = Number(m[2]);
  const dd = Number(m[3]);
  if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return null;
  return `${Number(m[1]) + 1911}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

const tag = (x: string, t: string) =>
  (x.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`, "i"))?.[1] ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").trim();

/** RSS → 공고 줄(公示送達 뺌). RSS 모양이 아니면 null */
export function parseRss(xml: string): TwNotice[] | null {
  if (!/<rss\b/i.test(xml) || !/<channel\b/i.test(xml)) return null;
  const out: TwNotice[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const x = m[0];
    const title = decodeHtml(plainText(decodeHtml(tag(x, "title")))).trim();
    const body = plainText(decodeHtml(tag(x, "description")));
    if (isServiceByPublication(title, body)) continue;
    const pid = pidOf(tag(x, "link"));
    if (!pid || !title) continue;
    const d = new Date(tag(x, "pubDate"));
    out.push({ pid, title, url: detailUrl(pid), date: isNaN(d.getTime()) ? null : taipeiDay.format(d), body });
  }
  return out;
}

/** 목록 데이터 JSON → {전체 수, 공고 줄(公示送達 뺌)}. 모양이 다르면 null */
export function parseListJson(json: string): { count: number; rows: TwNotice[] } | null {
  let j: { Count?: unknown; Html?: unknown };
  try {
    j = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof j.Count !== "number" || typeof j.Html !== "string") return null;
  const rows: TwNotice[] = [];
  for (const m of j.Html.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)) {
    const tr = m[0];
    const a = tr.match(/<a\b[^>]*href=['"]?([^'" >]+)[^>]*>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    const title = plainText(decodeHtml(a[2])).trim();
    if (isServiceByPublication(title)) continue;
    const pid = pidOf(a[1]);
    if (!pid || !title) continue;
    const date = plainText(tr).match(/\b(20\d{2})-(\d{2})-(\d{2})\b/)?.[0] ?? null;
    rows.push({ pid, title, url: detailUrl(pid), date, body: "" });
  }
  return { count: j.Count, rows };
}

/** 상세 화면 → 본문·發文日期·發文字號·발신 기관·첨부. 본문 칸이 없으면 null */
export function parseDetail(html: string): TwDetail | null {
  const p = html.match(/<div\s+id=["']paragraph["'][^>]*>([\s\S]*?)<\/div>/i);
  if (!p) return null;
  const body = plainText(decodeHtml(p[1].replace(/<br\s*\/?>/gi, "\n")));
  const attachments: TwAttachment[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href=['"]([^'"]*\/App_Ashx\/File\.ashx\?FileID=[^'"]+)['"][^>]*title=['"]([^'"]+)['"]/gi)) {
    const url = new URL(decodeHtml(m[1]), TW_TRADE_BASE).toString();
    if (!attachments.some((x) => x.url === url)) attachments.push({ name: decodeHtml(m[2]).trim(), url });
  }
  return {
    body,
    issuedOn: rocDate(body.match(/發文日期[：:]\s*([^\n發]+)/)?.[1] ?? ""),
    docNo: body.match(/發文字號[：:]\s*([^\s附主]+)/)?.[1]?.trim() ?? null,
    issuer: body.match(/^\s*(經濟部(?:國際貿易署)?)\s*公告/)?.[1] ?? null,
    attachments,
  };
}

/** 글 속 CCC 번호(10자리+검사 숫자, "CCC" 앞말은 있어도 없어도). 같은 번호는 한 번 */
export function cccCodes(text: string): string[] {
  return [...new Set([...text.matchAll(/(\d{4})\.(\d{2})\.(\d{2})\.(\d{2})-(\d)/g)].map((m) => m[0]))];
}
export const hs6OfCcc = (ccc: string) => ccc.slice(0, 4) + ccc.slice(5, 7);

/** 輸出入規定 조건 코드("代號「441」", "代號「112」及「441」") */
export function ruleCodes(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/代號((?:\s*[「『"“]?\s*[A-Z0-9]{2,3}\s*[」』"”]?\s*[、，,及與和]?)+)/g)) for (const c of m[1].matchAll(/[A-Z0-9]{2,3}/g)) out.add(c[0]);
  return [...out];
}

/** "等3項" → 3 (첫 품목만 글자로 나오는 공고) */
export const moreItems = (text: string): number | null => {
  const m = text.match(/等\s*(\d+)\s*項/);
  return m ? Number(m[1]) : null;
};

/** 첨부 중 貨品變更明細表(PDF). 없으면 null */
export const changeTable = (a: readonly TwAttachment[]): TwAttachment | null => a.find((x) => /明細表/.test(x.name) && /\.pdf$/i.test(x.name)) ?? null;

/** CCC 번호를 찾을 첨부 PDF 상한(공고 하나당, 2026-12-10 담당자 결정) */
export const TABLE_PDF_MAX = 3;
/**
 * CCC 번호를 찾을 첨부 PDF(담당자 결정 2026-12-10): PDF 만, 최대 3개, 明細表 → 附件 → 그 밖(번호 이름 115D2000499-01.pdf 등) 순서.
 * 이름에 明細表나 附件이 있으면 公告가 같이 있어도 연다("公告附件-…變更明細表.pdf", "…公告_附件.pdf", "…公告及附件.pdf").
 * 그렇지 않고 이름에 公告·函·說明이 있으면 건너뛴다("…公告.pdf", "復函.pdf", "說明.pdf").
 */
export function tablePdfs(a: readonly TwAttachment[]): TwAttachment[] {
  const pdf = a.filter((x) => /\.pdf$/i.test(x.name) && (/明細表|附件/.test(x.name) || !/公告|函|說明/.test(x.name)));
  const rank = (x: TwAttachment) => (/明細表/.test(x.name) ? 0 : /附件/.test(x.name) ? 1 : 2);
  return [...pdf].sort((x, y) => rank(x) - rank(y)).slice(0, TABLE_PDF_MAX);
}
