// 실제 구현: 대만 財政部關務署(https://web.customs.gov.tw, 2026-12-10, 94단계).
// - 이용조건 「財政部關務署」政府網站資料開放宣告(/singlehtml/694): 상업 이용 가능, "使用時，應註明出處".
// - robots.txt: `Disallow: /download/` 만. 첨부·공고 PDF 는 모두 /download/ 라 부르지 않는다(부르는 주소는 아래 4가지 화면뿐).
// - 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 그날은 멈춘다(TwCustomsStopError, UA 를 바꾸는 등 우회하지 않음).
// - 업무 공고 2쪽부터·제목 검색은 form1 POST(csrfToken 은 1쪽 GET 화면에서, 쿠키 없음). 한 쪽 크기 지정은 무시되고 10줄 고정.
// - onPage(--save-dir)에는 거른 뒤의 값(JSON)만 넘긴다. 원문 HTML 은 넘기지 않는다(개인·회사 처분 제목이 남지 않게).

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { TWC_AD_INDEX, TWC_DRAFTS, TWC_NOTICES, csrfOf, parseAdIndex, parseCases, parseCurrent, parseList } from "./parse";
import type { TwCustomsAdapter, TwcList } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];
const ALLOWED = [/^\/multiplehtml\/717$/, /^\/singlehtml\/717$/, /^\/multiplehtml\/698$/, /^\/multiplehtml\/2827$/];

export class TwCustomsStopError extends Error {}

export function createTwCustomsReal(opts: { onPage?: (name: string, data: string) => void } = {}): TwCustomsAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  let csrf: string | null = null;
  const request = async (url: string, init?: { form?: Record<string, string> }): Promise<string> => {
    const u = new URL(url);
    if (u.hostname !== "web.customs.gov.tw") throw new Error(`關務署 밖 주소라 부르지 않음: ${url}`);
    if (u.pathname.toLowerCase().startsWith("/download/")) throw new Error("robots.txt 금지(/download/)라 부르지 않음");
    if (!ALLOWED.some((re) => re.test(u.pathname))) throw new Error(`반덤핑·업무 공고·회신 목록 밖 주소라 부르지 않음: ${u.pathname}`);
    if (stopped) throw new TwCustomsStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, {
        method: init?.form ? "POST" : "GET",
        headers: { "User-Agent": OVERSEAS_USER_AGENT, ...(init?.form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
        body: init?.form ? new URLSearchParams(init.form) : undefined,
        signal: AbortSignal.timeout(60_000),
      });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: 關務署가 요청을 막음, 오늘은 멈춤`;
        throw new TwCustomsStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const human = humanCheckReason(html);
      if (human) {
        stopped = `${human}: 關務署 오늘은 멈춤`;
        throw new TwCustomsStopError(stopped);
      }
      return html;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  const form = (fields: Record<string, string>) => ({
    csrfToken: csrf ?? "",
    page: "1",
    isPage: "true",
    pageSize: "10",
    orderField: "",
    orderType: "",
    categoryParam: "",
    categoryCode: "",
    cntId: "",
    svcId: "",
    titleOld: "",
    title: "",
    onlineTimeStartString: "",
    onlineTimeEndString: "",
    ewpt041Uuid: "",
    ...fields,
  });
  const list = (name: string, html: string): TwcList => {
    const r = parseList(html);
    opts.onPage?.(name, JSON.stringify(r)); // 개인·회사 처분을 뺀 줄만
    return r;
  };
  const notices1 = async (): Promise<string> => {
    const html = await request(TWC_NOTICES);
    csrf = csrfOf(html) ?? csrf;
    return html;
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async adIndex() {
      const r = parseAdIndex(await request(TWC_AD_INDEX));
      if (!r) throw new TwCustomsStopError("반덤핑 목차 모양이 아님(화면이 바뀌었을 수 있음)");
      opts.onPage?.("ad-index.json", JSON.stringify(r));
      return r;
    },
    async current(url) {
      const r = parseCurrent(await request(url));
      opts.onPage?.("ad-current.json", JSON.stringify(r));
      return r;
    },
    async cases(url) {
      const r = parseCases(await request(url));
      opts.onPage?.(`ad-cases-${new URL(url).searchParams.get("cntId")}.json`, JSON.stringify(r));
      return r;
    },
    async notices(page) {
      if (page <= 1) return list("notices-1.json", await notices1());
      if (!csrf) await notices1();
      return list(`notices-${page}.json`, await request(TWC_NOTICES, { form: form({ page: String(page) }) }));
    },
    async searchNotices(word, from, to, page) {
      if (!csrf) await notices1();
      return list(`search-${page}.json`, await request(TWC_NOTICES, { form: form({ page: String(page), isPage: page > 1 ? "true" : "", title: word, onlineTimeStartString: from, onlineTimeEndString: to }) }));
    },
    async drafts() {
      return list("drafts.json", await request(TWC_DRAFTS));
    },
  };
}
