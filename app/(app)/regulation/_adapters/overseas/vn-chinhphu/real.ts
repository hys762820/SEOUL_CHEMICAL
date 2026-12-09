// 실제 구현: 베트남 정부 포털 법령 초안 의견수렴(https://chinhphu.vn/du-thao-vbqppl, 2026-12-10, 11단계).
// - robots.txt "User-agent: * Allow: /"(2026-12-10). 재사용 조건: 화면 아래 "Ghi rõ nguồn 'Cục Thông tin và Truyền thông Chính phủ' hoặc 'www.chinhphu.vn'
//   khi phát hành lại thông tin từ các nguồn này." → 화면 출처를 www.chinhphu.vn 으로 표기한다.
// - UA regulation-monitor/1.0, 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(DraftStopError, 우회하지 않음). TLS 검증은 그대로.
// - 첨부 파일은 받지 않는다(이름·링크만).

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { CHINHPHU_CLOSED_GRID, CHINHPHU_DRAFT_LIST, parseDraftDetail, parseDraftList, type DraftListPage } from "./parse";
import type { DraftAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];

export class DraftStopError extends Error {}

/** onPage: 받은 화면 글자를 돌려준다(시험용으로 받아 두기, run-vn-drafts.mjs --save-dir). 이름은 샘플 구현과 같은 규칙(list1.html, pb-pN.html, d<ID>.html) */
export function createDraftReal(opts: { onPage?: (name: string, html: string) => void } = {}): DraftAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string, init: RequestInit = {}): Promise<string> => {
    if (!url.startsWith("https://chinhphu.vn/")) throw new Error(`chinhphu.vn 밖 주소라 부르지 않음: ${url}`);
    if (stopped) throw new DraftStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, { ...init, headers: { "User-Agent": OVERSEAS_USER_AGENT, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(60_000) });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: chinhphu.vn 이 요청을 막음, 오늘은 멈춤`;
        throw new DraftStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const human = humanCheckReason(html);
      if (human) {
        stopped = `${human}: chinhphu.vn 오늘은 멈춤`;
        throw new DraftStopError(stopped);
      }
      return html;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  const page = (html: string): DraftListPage => {
    const p = parseDraftList(html);
    if (!p) throw new DraftStopError("의견수렴 목록 표가 없는 화면(화면 모양이 바뀌었거나 사람 확인 화면일 수 있음)");
    return p;
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async firstPage() {
      const html = await request(CHINHPHU_DRAFT_LIST);
      opts.onPage?.("list1.html", html);
      return page(html);
    },
    async nextClosedPage(prev) {
      const n = (prev.currentPage ?? 1) + 1;
      const body = new URLSearchParams({ ...prev.formFields, __EVENTTARGET: CHINHPHU_CLOSED_GRID, __EVENTARGUMENT: `Page$${n}` });
      const html = await request(CHINHPHU_DRAFT_LIST, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: CHINHPHU_DRAFT_LIST },
        body,
      });
      opts.onPage?.(`pb-p${n}.html`, html);
      return page(html);
    },
    async detail(id, url) {
      const html = await request(url);
      opts.onPage?.(`d${id}.html`, html);
      return parseDraftDetail(html, id);
    },
  };
}
