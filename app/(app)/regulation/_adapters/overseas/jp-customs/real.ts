// 실제 구현: 일본 세관(https://www.customs.go.jp, 2026-12-10, 88단계).
// - 이용규약: 상용 이용 가능, PDL1.0(출처 기재, 가공하면 가공 표시). robots.txt 전부 허용. PDF 는 받지 않는다.
// - UA regulation-monitor/1.0, 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(CustomsStopError, 우회하지 않음).
// - 화면은 Shift_JIS(새 소식·특수관세·회답 상세)와 UTF-8(사전교시 검색)이 섞여 있어 응답 머리·meta 의 charset 으로 읽는다.

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import {
  CUSTOMS_CHOSA,
  CUSTOMS_KAZEI,
  CUSTOMS_NEWS,
  CUSTOMS_RULING_FORM,
  CUSTOMS_RULING_RESULT,
  parseChosa,
  parseKazei,
  parseNews,
  parseRulingDetail,
  parseRulingList,
  rulingFormFields,
  rulingQuery,
} from "./parse";
import type { CustomsAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];

export class CustomsStopError extends Error {}

/** onPage: 받은 화면 글자를 돌려준다(시험용으로 받아 두기, run-jp-customs.mjs --save-dir) */
export function createCustomsReal(opts: { onPage?: (name: string, html: string) => void } = {}): CustomsAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string, name: string, body?: URLSearchParams): Promise<string> => {
    const u = new URL(url);
    if (u.hostname !== "www.customs.go.jp") throw new Error(`세관 밖 주소라 부르지 않음: ${url}`);
    if (/\.pdf$/i.test(u.pathname)) throw new Error(`PDF 는 받지 않음: ${url}`);
    if (stopped) throw new CustomsStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, {
        method: body ? "POST" : "GET",
        body,
        headers: { "User-Agent": OVERSEAS_USER_AGENT, ...(body ? { "Content-Type": "application/x-www-form-urlencoded", Referer: CUSTOMS_RULING_FORM } : {}) },
        signal: AbortSignal.timeout(60_000),
      });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: customs.go.jp 이 요청을 막음, 오늘은 멈춤`;
        throw new CustomsStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const head = buf.subarray(0, 3000).toString("latin1");
      const cs = (res.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] ?? head.match(/charset=["']?([\w-]+)/i)?.[1] ?? "utf-8").toLowerCase();
      let text: string;
      try {
        text = new TextDecoder(cs === "x-sjis" || cs === "sjis" ? "shift_jis" : cs).decode(buf);
      } catch {
        text = buf.toString("utf8");
      }
      const human = humanCheckReason(text);
      if (human) {
        stopped = `${human}: customs.go.jp 오늘은 멈춤`;
        throw new CustomsStopError(stopped);
      }
      opts.onPage?.(name, text);
      return text;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async news(today) {
      const rows = parseNews(await request(CUSTOMS_NEWS, "news.htm"), today);
      if (!rows) throw new CustomsStopError("새 소식 목록을 찾지 못함(화면 모양이 바뀌었을 수 있음)");
      return rows;
    },
    async duties() {
      const kazei = parseKazei(await request(CUSTOMS_KAZEI, "kazei.htm"));
      const chosa = parseChosa(await request(CUSTOMS_CHOSA, "chosa.htm"));
      if (!kazei || !chosa) throw new CustomsStopError("특수관세 표를 찾지 못함(화면 모양이 바뀌었을 수 있음)");
      return [...kazei, ...chosa];
    },
    async rulings(since, maxPages) {
      const hidden = rulingFormFields(await request(CUSTOMS_RULING_FORM, "jitsv001.jsp"));
      const rows = [];
      let total = 0;
      let pages = 0;
      for (let start = 1; pages < maxPages; start += 100) {
        const r = parseRulingList(await request(CUSTOMS_RULING_RESULT, `res-${start}.html`, rulingQuery(hidden, since, start)));
        pages += 1;
        if (!r) throw new CustomsStopError("사전교시 검색 결과 표를 찾지 못함(화면 모양이 바뀌었을 수 있음)");
        total = r.total;
        rows.push(...r.rows);
        if (!r.rows.length || start + 99 >= r.total) break;
      }
      return { total, rows, pages };
    },
    async rulingDetail(url) {
      return parseRulingDetail(await request(url, `detail-${url.split("/").pop()}`));
    },
  };
}
