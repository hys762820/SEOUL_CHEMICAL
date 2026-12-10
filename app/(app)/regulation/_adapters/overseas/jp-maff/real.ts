// 실제 구현: 일본 농림수산성 비료 고시·통지 목록(https://www.maff.go.jp, 2026-12-10, 90단계).
// - 이용조건: PDL1.0 준거(출처 기재, 가공하면 가공 표시, 상업 이용 가능). robots.txt 는 공사 입찰 파일 폴더만 막음.
// - UA regulation-monitor/1.0, 하루 1번(목록 화면). 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(MaffStopError, 우회하지 않음).
// - PDF 는 받지 않는다(HEAD 도 하지 않음). 목록 글자만 본다.

import { OVERSEAS_USER_AGENT, humanCheckReason } from "../common";
import { MAFF_FERT_LIST, parseFertList } from "./parse";
import type { MaffAdapter } from "./types";

const STOP = [403, 412, 429, 503];

export class MaffStopError extends Error {}

export function createMaffReal(opts: { onPage?: (name: string, html: string) => void } = {}): MaffAdapter {
  let calls = 0;
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async fertList() {
      calls += 1;
      const res = await fetch(MAFF_FERT_LIST, { headers: { "User-Agent": OVERSEAS_USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (STOP.includes(res.status)) throw new MaffStopError(`HTTP ${res.status}: maff.go.jp 이 요청을 막음, 오늘은 멈춤`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const human = humanCheckReason(html);
      if (human) throw new MaffStopError(`${human}: maff.go.jp 오늘은 멈춤`);
      opts.onPage?.("kokuji.html", html);
      const rows = parseFertList(html);
      if (!rows) throw new MaffStopError("비료 고시 목록을 찾지 못함(화면 모양이 바뀌었을 수 있음)");
      return rows;
    },
  };
}
