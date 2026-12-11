// 실제 구현: 일본 NITE-CHRIP(https://www.chem-info.nite.go.jp, 2026-12-10, 92단계). 업데이트 이력 화면과 그 별지만 쓴다(물질 검색 화면은 부르지 않음).
// - 이용조건: 상업 이용 가능, 출처·가공 표시, CAS 재배포 금지, 대량 통신이면 막을 수 있음 → 한 번에 하나, 요청 사이 3.5초, 하루 보통 1번.
// - robots.txt 는 503 "Access denied."(읽지 못함, 2026-12-09·10). 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(NiteStopError, 우회하지 않음).

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { NITE_SUB_DIR, NITE_UPDATE, parseSubXlsx, parseUpdateHistory } from "./parse";
import type { NiteAdapter } from "./types";

const GAP_MS = 3500;
const STOP = [403, 412, 429, 503];

export class NiteStopError extends Error {}

export function createNiteReal(opts: { onPage?: (name: string, data: string | Uint8Array) => void } = {}): NiteAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string): Promise<Response> => {
    const u = new URL(url);
    if (u.hostname !== "www.chem-info.nite.go.jp") throw new Error(`CHRIP 밖 주소라 부르지 않음: ${url}`);
    if (u.pathname !== new URL(NITE_UPDATE).pathname && !u.pathname.startsWith(NITE_SUB_DIR)) throw new Error(`업데이트 이력·별지 밖 주소라 부르지 않음: ${url}`);
    if (stopped) throw new NiteStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, { headers: { "User-Agent": OVERSEAS_USER_AGENT }, signal: AbortSignal.timeout(90_000) });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: NITE-CHRIP 이 요청을 막음, 오늘은 멈춤`;
        throw new NiteStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async history() {
      const html = await (await request(NITE_UPDATE)).text();
      const human = humanCheckReason(html);
      if (human) {
        stopped = `${human}: NITE-CHRIP 오늘은 멈춤`;
        throw new NiteStopError(stopped);
      }
      opts.onPage?.("update.html", html);
      const r = parseUpdateHistory(html);
      if (!r) throw new NiteStopError("업데이트 이력 회차를 찾지 못함(화면 모양이 바뀌었을 수 있음)");
      return r;
    },
    async sub(url) {
      const buf = new Uint8Array(await (await request(url)).arrayBuffer());
      opts.onPage?.(url.split("/").pop() ?? "sub.xlsx", buf);
      return parseSubXlsx(buf);
    },
  };
}
