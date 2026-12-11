// 실제 구현: 호주·뉴질랜드 식품기준청(www.foodstandards.gov.au) RSS 4개(2026-12-10, 102단계).
// - 이용조건(/legal-policies/copyright): CC BY 4.0, "you must attribute the work in the following manner: © Food Standards Australia New Zealand",
//   "The attribution must not, in any way, suggest that FSANZ endorses you", 로고·제3자 자료 제외 → 로고·보증처럼 보이는 문구는 쓰지 않는다.
// - robots.txt: /admin/·/search/·/user/·/core/·/profiles/ 등 관리 경로만 금지. RSS 4개만 부른다(상세·의견 수렴 화면은 부르지 않음).
// - 조건부 요청: 서버가 ETag·Last-Modified 를 준다(2026-12-10 확인, If-None-Match 로 304). 지난 값을 붙여 안 바뀐 날은 다시 받지 않는다.
// - UA regulation-monitor/1.0, 한 번에 하나, 요청 사이 2.5초, 응답 대기 60초. 403·412·429·503·사람 확인 화면·시간 초과면 멈춘다(FsanzStopError, 우회하지 않음).

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { FSANZ_HOST, fsanzFeedUrl, parseFsanzFeed } from "./parse";
import type { FsanzAdapter } from "./types";

const GAP_MS = 2500;
const TIMEOUT_MS = 60_000;
const STOP = [403, 412, 429, 503];

export class FsanzStopError extends Error {}

export function createFsanzReal(opts: { onPage?: (name: string, xml: string) => void } = {}): FsanzAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async feed(key, cond) {
      const url = fsanzFeedUrl(key);
      if (new URL(url).hostname !== FSANZ_HOST) throw new Error(`FSANZ 밖 주소라 부르지 않음: ${url}`);
      if (stopped) throw new FsanzStopError(stopped);
      const wait = nextAt - Date.now();
      if (wait > 0) await sleep(wait);
      calls += 1;
      try {
        const headers: Record<string, string> = { "User-Agent": OVERSEAS_USER_AGENT, Accept: "application/rss+xml, application/xml" };
        if (cond?.etag) headers["If-None-Match"] = cond.etag;
        if (cond?.lastModified) headers["If-Modified-Since"] = cond.lastModified;
        let res: Response;
        try {
          res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
        } catch (e) {
          if (e instanceof Error && /timeout|aborted/i.test(`${e.name} ${e.message}`)) {
            stopped = `응답 없음(${TIMEOUT_MS / 1000}초): foodstandards.gov.au 오늘은 멈춤`;
            throw new FsanzStopError(stopped);
          }
          throw e;
        }
        if (STOP.includes(res.status)) {
          stopped = `HTTP ${res.status}: foodstandards.gov.au 가 요청을 막음, 오늘은 멈춤`;
          throw new FsanzStopError(stopped);
        }
        const next = { etag: res.headers.get("etag"), lastModified: res.headers.get("last-modified") };
        if (res.status === 304) return { notModified: true, cond: { etag: next.etag ?? cond?.etag ?? null, lastModified: next.lastModified ?? cond?.lastModified ?? null } };
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const xml = await res.text();
        const human = humanCheckReason(xml);
        if (human) {
          stopped = `${human}: foodstandards.gov.au 오늘은 멈춤`;
          throw new FsanzStopError(stopped);
        }
        const items = parseFsanzFeed(key, xml);
        if (!items) throw new Error(`${key} RSS 모양이 아님(화면이 바뀌었을 수 있음)`);
        opts.onPage?.(`${key}.xml`, xml);
        return { notModified: false, cond: next, items };
      } finally {
        nextAt = Date.now() + GAP_MS;
      }
    },
  };
}
