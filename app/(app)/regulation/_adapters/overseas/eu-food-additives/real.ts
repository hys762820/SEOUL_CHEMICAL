// 실제 구현: EU 집행위 식품·사료 포털 식품첨가물 DB(2026-12-10, 98단계). 받는 날(주 1회, eu-food-additives.ts)에 전체 목록 JSON 1번 + 식품 분류 이름 목록 1번.
// - 이용조건: 집행위 legal notice "© European Union … licensed under … CC BY 4.0 … reuse is allowed, provided appropriate credit is given and changes are indicated."
// - robots.txt(ec.europa.eu): food 쪽 금지는 /food/archive/ 뿐. 화면이 부르는 데이터 주소(공식 문서 없음)라는 점은 regulation.md 에만 적는다.
// - 받기 시간 상한 120초(담당자 결정). 403·412·429·503 이거나 사람 확인 화면이면 멈춘다(EufaStopError, 우회하지 않음).

import { OVERSEAS_USER_AGENT, humanCheckReason } from "../common";
import { EUFA_CATEGORIES, EUFA_LIST, parseEufaList, parseFoodCategories } from "./parse";
import type { EufaAdapter } from "./types";

const STOP = [403, 412, 429, 503];
const TIMEOUT_MS = 120_000;

export class EufaStopError extends Error {}

export function createEufaReal(opts: { onPage?: (name: string, data: string) => void } = {}): EufaAdapter {
  let calls = 0;
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async list() {
      calls += 1;
      const res = await fetch(EUFA_LIST, { headers: { "User-Agent": OVERSEAS_USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (STOP.includes(res.status)) throw new EufaStopError(`HTTP ${res.status}: EU 식품첨가물 DB 가 요청을 막음`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (humanCheckReason(text)) throw new EufaStopError("사람 확인 화면: EU 식품첨가물 DB");
      const r = parseEufaList(text);
      if (!r) throw new EufaStopError("EU 식품첨가물 목록 모양이 아님(화면이 바뀌었을 수 있음)");
      opts.onPage?.("eufa-list.json", JSON.stringify(r)); // 펼친 값만(원문 12.6MB 는 저장하지 않음)
      return r;
    },
    async categories() {
      await new Promise((r) => setTimeout(r, 2500)); // 목록 다음 요청 사이 간격
      calls += 1;
      const res = await fetch(EUFA_CATEGORIES, { headers: { "User-Agent": OVERSEAS_USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (STOP.includes(res.status)) throw new EufaStopError(`HTTP ${res.status}: EU 식품첨가물 DB 가 요청을 막음`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = parseFoodCategories(await res.text());
      if (!r) throw new Error("식품 분류 이름 목록 모양이 아님");
      return r;
    },
  };
}
