// 실제 구현: 일본 消費者庁(https://www.caa.go.jp, 2026-12-10, 97단계). 식품첨가물 첫 화면·「第2 添加物」 고시문 화면·신구대조표 PDF 만 부른다.
// - 이용규약(/terms_of_use/): PDL1.0 준거, "出典:消費者庁ウェブサイト (当該ページのURL)", 가공하면 "編集・加工等を行ったこと及びその主体を記載".
// - robots.txt: `Disallow: /service-by-publication/assets/` 만. 그 아래는 부르지 않는다(주소 검사).
// - 지정첨가물 목록(ffcr.or.jp)은 이용조건을 확인하지 않아 부르지 않는다(이름 확인에만 썼다, regulation.md).
// - 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 그날은 멈춘다(JpCaaStopError, 우회하지 않음).

import { extractText, getDocumentProxy } from "unpdf";
import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import { CAA_FOOD_ADDITIVES, CAA_KOKUJI, parseKokujiList, parseNotices } from "./parse";
import type { JpCaaAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];
const MAX_PDF_BYTES = 10_000_000;

export class JpCaaStopError extends Error {}

export function createJpCaaReal(opts: { onPage?: (name: string, data: string) => void } = {}): JpCaaAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string): Promise<Response> => {
    const u = new URL(url);
    if (u.hostname !== "www.caa.go.jp") throw new Error(`消費者庁 밖 주소라 부르지 않음: ${u.hostname}`);
    if (u.pathname.startsWith("/service-by-publication/assets/")) throw new Error("robots.txt 금지 주소라 부르지 않음");
    if (!u.pathname.startsWith("/policies/policy/standards_evaluation/food_additives")) throw new Error(`식품첨가물 화면 밖 주소라 부르지 않음: ${u.pathname}`);
    if (stopped) throw new JpCaaStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, { headers: { "User-Agent": OVERSEAS_USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: 消費者庁가 요청을 막음, 오늘은 멈춤`;
        throw new JpCaaStopError(stopped);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  const html = async (url: string) => {
    const t = await (await request(url)).text();
    const human = humanCheckReason(t);
    if (human) {
      stopped = `${human}: 消費者庁 오늘은 멈춤`;
      throw new JpCaaStopError(stopped);
    }
    return t;
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async notices() {
      const r = parseNotices(await html(CAA_FOOD_ADDITIVES));
      if (!r) throw new JpCaaStopError("식품첨가물 화면 모양이 아님(화면이 바뀌었을 수 있음)");
      opts.onPage?.("notices.json", JSON.stringify(r));
      return r;
    },
    async kokuji() {
      const r = parseKokujiList(await html(CAA_KOKUJI));
      if (!r) throw new JpCaaStopError("「第2 添加物」 고시문 화면 모양이 아님(화면이 바뀌었을 수 있음)");
      opts.onPage?.("kokuji.json", JSON.stringify(r));
      return r;
    },
    async tableText(url) {
      const buf = new Uint8Array(await (await request(url)).arrayBuffer());
      if (buf.byteLength > MAX_PDF_BYTES) throw new Error(`신구대조표가 너무 큼(${buf.byteLength}바이트)`);
      if (String.fromCharCode(...buf.slice(0, 5)) !== "%PDF-") throw new Error("신구대조표가 PDF 가 아님");
      try {
        return (await extractText(await getDocumentProxy(buf), { mergePages: true })).text;
      } catch (e) {
        throw new Error(`신구대조표 글자를 읽지 못함: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
  };
}
