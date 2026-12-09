// 실제 구현: 베트남 국가 법률 데이터베이스(https://vbpl.vn, 법무부, 2026-12-10, 12단계).
// - 이용 근거: 시행령 52/2015/NĐ-CP(2023 개정) 제18조 2항(무료 활용·사용). 사이트 안 약관 화면은 없다. 2026년 대체 시행령 작성 중 → 나오면 다시 확인.
// - robots.txt: Allow: / · Disallow: /api/ · Disallow: /Pages/. /api/·/Pages/ 주소는 어떤 이유로도 부르지 않는다(화면 스크립트가 부르는 것을 따라 하지 않음).
// - UA regulation-monitor/1.0, 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(VbplStopError, 우회하지 않음).
// - 중앙 사이트맵 파일은 약 4MB(5,000줄), 상세 화면은 보통 0.1~0.6MB(큰 것 5.4MB).

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { VBPL_SITEMAP_INDEX, centralSitemaps, isBlockedVbplPath, parseSitemap, parseVbplDetail } from "./parse";
import type { VbplAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];

export class VbplStopError extends Error {}

export function createVbplReal(): VbplAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string): Promise<string> => {
    if (isBlockedVbplPath(url)) throw new Error(`vbpl.vn 의 막힌 주소(/api/·/Pages/) 또는 밖 주소라 부르지 않음: ${url}`);
    if (stopped) throw new VbplStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, { headers: { "User-Agent": OVERSEAS_USER_AGENT }, signal: AbortSignal.timeout(90_000), redirect: "manual" });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: vbpl.vn 이 요청을 막음, 오늘은 멈춤`;
        throw new VbplStopError(stopped);
      }
      // 다른 주소로 보내면 따라가지 않는다(막힌 주소로 가는 것을 막으려고)
      if (res.status >= 300 && res.status < 400) throw new Error(`HTTP ${res.status}: 다른 주소로 보냄(따라가지 않음)`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.text();
      const human = humanCheckReason(body);
      if (human) {
        stopped = `${human}: vbpl.vn 오늘은 멈춤`;
        throw new VbplStopError(stopped);
      }
      return body;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async centralSitemap() {
      const files = centralSitemaps(await request(VBPL_SITEMAP_INDEX));
      const out = [];
      for (const f of files) out.push(...parseSitemap(await request(f)));
      if (!out.length) throw new VbplStopError("중앙 사이트맵에 문서 주소가 없음(모양이 바뀌었을 수 있음)");
      return out;
    },
    async detail(url) {
      return parseVbplDetail(await request(url));
    },
  };
}
