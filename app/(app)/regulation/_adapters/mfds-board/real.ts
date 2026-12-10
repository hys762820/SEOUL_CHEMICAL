// 실제 구현: 식약처 누리집 RSS·게시판 목록(2026-12-09, 77단계 확인). 키 없음.
//   RSS  https://www.mfds.go.kr/www/rss/brd.do?brdId=<ntc0003 공지 | ntc0004 공고 | food0001 국외법령>
//        item: title · link(https://www.mfds.go.kr/brd/m_74|m_76|m_731/view.do?seq=…) · content:encoded(본문 앞부분 글자) · pubDate(GMT) · guid
//        (description 칸은 없다. 2026-12-09: 공지·공고 각 29건, 국외법령은 2020-05-18 글 2건뿐)
//   목록 https://www.mfds.go.kr/brd/<m_74|m_76|m_731>/list.do?srchFr=&srchTo=&page=  (한 쪽 10건, 줄: center_column 의 view.do?seq= 제목 · right_column 등록일)
//        맨 위 고정 공지(ul.list_notice)는 뺀다(같은 글이 아래 날짜 순 목록에도 나온다).
//   robots.txt(2026-12-09): User-agent: * Allow: /. 저작권: 공공저작물 자유이용(출처 표시, 저작권법 24조의2).
// User-Agent regulation-monitor/1.0, 한 번에 하나, 요청 사이 1.1초. 403·412·429·503 이나 사람 확인 화면이면 멈춘다(MfdsStopError, 우회하지 않음).

import { MfdsStopError } from "./types";
import type { MfdsBoard, MfdsBoardAdapter, MfdsListQuery, MfdsPost } from "./types";

const UA = "regulation-monitor/1.0";
const GAP_MS = 1100;
const HOST = "https://www.mfds.go.kr";
const BOARD_PATH: Record<MfdsBoard, string> = { ntc0003: "m_74", ntc0004: "m_76", food0001: "m_731" };

const dec = (s: string) =>
  s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&middot;/g, "·")
    .replace(/&amp;/g, "&");
const text = (h: string) => dec(dec(h).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const tag = (xml: string, t: string) => xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? "";
/** GMT 시각 → 서울 날짜 */
const seoulDay = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

export function createRealMfdsBoardAdapter(): MfdsBoardAdapter {
  let calls = 0;
  let last = 0;

  async function get(url: string): Promise<string> {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    calls++;
    let res: Response;
    let body: string;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
      body = await res.text();
    } finally {
      last = Date.now();
    }
    if ([403, 412, 429, 503].includes(res.status)) throw new MfdsStopError(`식약처 누리집이 요청을 받지 않음(HTTP ${res.status})`);
    if (/captcha|cf-chl|challenge-platform|Just a moment|are you a robot/i.test(body.slice(0, 5000))) throw new MfdsStopError("식약처 누리집 사람 확인 화면");
    if (!res.ok) throw new Error(`식약처 누리집 HTTP ${res.status}`);
    return body;
  }

  async function rss(board: MfdsBoard): Promise<MfdsPost[]> {
    const xml = await get(`${HOST}/www/rss/brd.do?brdId=${board}`);
    if (!/<rss[\s>]/.test(xml.slice(0, 2000))) throw new Error(`식약처 RSS(${board})가 RSS 가 아님(서비스 중단 화면일 수 있음)`);
    const out: MfdsPost[] = [];
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const it = m[1];
      const url = text(tag(it, "link"));
      const seq = url.match(/[?&]seq=(\d+)/)?.[1];
      const at = new Date(text(tag(it, "pubDate")));
      if (!seq || Number.isNaN(at.getTime())) continue;
      const summary = text(tag(it, "content:encoded"));
      out.push({ board, seq, title: text(tag(it, "title")), postedOn: seoulDay(at), url: `${HOST}/brd/${BOARD_PATH[board]}/view.do?seq=${seq}`, summary: summary || null });
    }
    return out;
  }

  async function list(board: MfdsBoard, q: MfdsListQuery): Promise<MfdsPost[]> {
    const p = new URLSearchParams({ srchFr: q.from, srchTo: q.to, srchWord: "", srchTp: "", page: String(q.page) });
    const html = await get(`${HOST}/brd/${BOARD_PATH[board]}/list.do?${p}`);
    // 고정 공지 묶음(ul.list_notice)을 지우고 날짜 순 목록만 읽는다
    const body = html.replace(/<ul class="list_notice">[\s\S]*?<\/ul>/, "");
    const out: MfdsPost[] = [];
    for (const m of body.matchAll(/<div class="center_column">\s*<a href="\.\/view\.do\?seq=(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<div class="right_column">\s*(\d{4}-\d{2}-\d{2})\s*<\/div>/g)) {
      out.push({ board, seq: m[1], title: text(m[2]), postedOn: m[3], url: `${HOST}/brd/${BOARD_PATH[board]}/view.do?seq=${m[1]}`, summary: null });
    }
    return out;
  }

  return { source: "real", rss, list, calls: () => calls };
}
