// 실제 구현: 대만 經濟部國際貿易署(https://www.trade.gov.tw, 2026-12-10, 93단계). 공고 RSS·목록 데이터·상세·첨부 明細表 PDF 만 부른다.
// - 이용조건 「政府網站資料開放宣告」: 政府資料開放授權條款 第1版, 상업 이용 가능, "使用時，應註明出處".
// - robots.txt 는 파일이 아니라 사이트 HTML 화면(200 text/html, 2026-12-09·10). 규칙이 없어 아래처럼 스스로 아껴 부른다.
// - 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 그날은 멈춘다(TwTradeStopError, UA 를 바꾸는 등 우회하지 않음).
// - 첨부는 이름에 明細表 가 있는 PDF 만(공고 PDF·ODT·DOC 는 받지 않음). PDF 글자는 unpdf(저장소에 이미 있는 패키지)로 읽어 CCC 번호만 돌려준다.

import { extractText, getDocumentProxy } from "unpdf";
import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { TW_TRADE_LIST, TW_TRADE_NODE, TW_TRADE_RSS, cccCodes, parseDetail, parseListJson, parseRss } from "./parse";
import type { TwTradeAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];
const MAX_PDF_BYTES = 5_000_000;
const ALLOWED_PATHS = ["/rss/list.aspx", "/app_ashx/getdatabynodeid.ashx", "/pages/detail.aspx", "/app_ashx/file.ashx"];

export class TwTradeStopError extends Error {}

export function createTwTradeReal(opts: { onPage?: (name: string, data: string | Uint8Array) => void } = {}): TwTradeAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string): Promise<Response> => {
    const u = new URL(url);
    if (u.hostname !== "www.trade.gov.tw") throw new Error(`국제무역서 밖 주소라 부르지 않음: ${url}`);
    if (!ALLOWED_PATHS.includes(u.pathname.toLowerCase())) throw new Error(`공고·목록·상세·첨부 밖 주소라 부르지 않음: ${u.pathname}`);
    if (stopped) throw new TwTradeStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, { headers: { "User-Agent": OVERSEAS_USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: 국제무역서가 요청을 막음, 오늘은 멈춤`;
        throw new TwTradeStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  const textOf = async (url: string): Promise<string> => {
    const t = await (await request(url)).text();
    const human = humanCheckReason(t);
    if (human) {
      stopped = `${human}: 국제무역서 오늘은 멈춤`;
      throw new TwTradeStopError(stopped);
    }
    return t;
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async rss() {
      const xml = await textOf(TW_TRADE_RSS);
      const r = parseRss(xml);
      if (!r) throw new TwTradeStopError("공고 RSS 모양이 아님(화면이 바뀌었을 수 있음)");
      opts.onPage?.("rss.json", JSON.stringify(r)); // 公示送達을 뺀 줄만 남긴다(원문 RSS 는 저장하지 않음)
      return r;
    },
    async list(from, to, page) {
      const q = new URLSearchParams({ nodeID: TW_TRADE_NODE, keyword: "", calendarTo: to.replace(/-/g, "/"), calendarFrom: from.replace(/-/g, "/"), history: "", datatime: "custom", pageindex: String(page) });
      const r = parseListJson(await textOf(`${TW_TRADE_LIST}?${q}`));
      if (!r) throw new TwTradeStopError("목록 데이터 모양이 아님(화면이 바뀌었을 수 있음)");
      opts.onPage?.(`list-${page}.json`, JSON.stringify(r));
      return r;
    },
    async detail(url) {
      const html = await textOf(url);
      const d = parseDetail(html);
      if (d) opts.onPage?.(`detail-${new URL(url).searchParams.get("pid")}.html`, html);
      return d;
    },
    async tableCodes(url) {
      // 93단계 고침(2026-12-10): 예전에는 PDF 아님·글자 추출 오류를 null("번호 없음")로 돌려 "첫 품목만 확인"이 됐다(12/1 明細表: 1차 3개, 2차 0개).
      // 이제는 던져서 그 공고를 다음 날 다시 한다. 번호가 정말 없을 때만 [].
      const res = await request(url);
      const buf = new Uint8Array(await res.arrayBuffer());
      const head = String.fromCharCode(...buf.slice(0, 5));
      if (buf.byteLength > MAX_PDF_BYTES) throw new Error(`첨부가 너무 큼(${buf.byteLength}바이트)`);
      if (head !== "%PDF-") throw new Error(`첨부가 PDF 가 아님(${res.headers.get("content-type") ?? "종류 없음"}, ${buf.byteLength}바이트)`);
      let text: string;
      try {
        ({ text } = await extractText(await getDocumentProxy(buf), { mergePages: true }));
      } catch (e) {
        throw new Error(`PDF 글자를 읽지 못함: ${e instanceof Error ? e.message : String(e)}`);
      }
      const codes = cccCodes(text);
      opts.onPage?.(`table-${new URL(url).searchParams.get("FileID")}.json`, JSON.stringify(codes)); // 번호만
      return codes;
    },
  };
}
