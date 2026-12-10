// 실제 구현: 영국 HSE(www.hse.gov.uk) 화학물질 목록 화면 4개(2026-12-10, 99단계).
// - 이용조건: /help/copyright.htm "re-use … under the terms of the Open Government Licence", 권장 출처 문구 "Contains public sector information published by
//   the Health and Safety Executive and licensed under the Open Government Licence", "The HSE logo cannot be reproduced …" → 로고는 쓰지 않는다.
// - robots.txt: /data·/search·/PRESS·/RESEARCH, /*.xls(→ .xlsx 도 걸림)·/*.doc 등 금지. 목록 화면(HTML)만 부르고 엑셀은 받지 않는다(HEAD 도 하지 않음).
// - UA regulation-monitor/1.0, 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(HseStopError, 우회하지 않음).

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { HSE_HOST, HSE_LISTS, hseUrl, parseHsePage } from "./parse";
import type { HseAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];

export class HseStopError extends Error {}

/** 부르지 않는 주소: HSE 밖, robots.txt 금지 경로(/data·/search 등), 파일(엑셀·문서·그림) */
export function hseBlockedReason(url: string): string | null {
  const u = new URL(url);
  if (u.hostname !== HSE_HOST) return "HSE 밖 주소";
  if (/^\/(data|search|press|research|comah|falls|opsunit|oshcr)(\/|$)/i.test(u.pathname)) return "robots.txt 금지 경로";
  if (/\.(xlsx?|csv|ods|docx?|pptx?|pdf|jpe?g|png|gif|zip)$/i.test(u.pathname)) return "파일(엑셀 등)은 받지 않음";
  if (!/\.htm$/i.test(u.pathname)) return "목록 화면(.htm)만 부름";
  return null;
}

export function createHseReal(opts: { onPage?: (name: string, html: string) => void } = {}): HseAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string, name: string): Promise<string> => {
    const blocked = hseBlockedReason(url);
    if (blocked) throw new Error(`${blocked}라 부르지 않음: ${url}`);
    if (stopped) throw new HseStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, { headers: { "User-Agent": OVERSEAS_USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: hse.gov.uk 가 요청을 막음, 오늘은 멈춤`;
        throw new HseStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const human = humanCheckReason(html);
      if (human) {
        stopped = `${human}: hse.gov.uk 오늘은 멈춤`;
        throw new HseStopError(stopped);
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
    async page(key) {
      const l = HSE_LISTS.find((x) => x.key === key)!;
      const p = parseHsePage(await request(hseUrl(l), `${key}.htm`));
      if (!p) throw new Error(`${l.nameEn}: 본문 칸을 찾지 못함(화면 모양이 바뀌었을 수 있음)`);
      return p;
    },
  };
}
