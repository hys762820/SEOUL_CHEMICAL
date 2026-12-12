// 실제 구현: 일본 후생노동성 "職場における化学物質対策について"(https://www.mhlw.go.jp, 2026-12-10, 91단계).
// - 이용조건: PDL1.0 준거(출처 기재, 가공하면 가공 표시, 상업 이용 가능). robots.txt 는 /cgi-bin/·/images/ 등만 막음.
// - UA regulation-monitor/1.0, 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(MhlwStopError, 우회하지 않음).
// - PDF·엑셀은 받지 않는다. 연결 화면은 남길 새 줄(HTML)만 1번씩.

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { MHLW_CHEM_PAGE, parseMhlwDetail, parseShinchaku } from "./parse";
import type { MhlwAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];

export class MhlwStopError extends Error {}

export function createMhlwReal(opts: { onPage?: (name: string, html: string) => void } = {}): MhlwAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string, name: string): Promise<string> => {
    const u = new URL(url);
    if (u.hostname !== "www.mhlw.go.jp") throw new Error(`후생성 밖 주소라 부르지 않음: ${url}`);
    if (/\.(pdf|xlsx?|docx?|zip)$/i.test(u.pathname)) throw new Error(`PDF·엑셀은 받지 않음: ${url}`);
    if (stopped) throw new MhlwStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, { headers: { "User-Agent": OVERSEAS_USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: mhlw.go.jp 이 요청을 막음, 오늘은 멈춤`;
        throw new MhlwStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const human = humanCheckReason(html);
      if (human) {
        stopped = `${human}: mhlw.go.jp 오늘은 멈춤`;
        throw new MhlwStopError(stopped);
      }
      opts.onPage?.(name, html);
      return html;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async shinchaku() {
      const rows = parseShinchaku(await request(MHLW_CHEM_PAGE, "anzen.html"));
      if (!rows) throw new MhlwStopError("新着 칸을 찾지 못함(화면 모양이 바뀌었을 수 있음)");
      return rows;
    },
    async detail(url) {
      return parseMhlwDetail(await request(url, `detail-${new URL(url).pathname.split("/").pop()}`));
    },
  };
}
