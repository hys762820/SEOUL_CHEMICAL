// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면·별지를 돌려준다(시험·dry-run 용). 별지는 주소 끝 파일 이름으로 찾는다.

import { parseSubXlsx, parseUpdateHistory, type NiteSheet } from "./parse";
import type { NiteAdapter } from "./types";

export function createNiteSample(data: { history: string; subs: Record<string, Uint8Array | NiteSheet[]> }): NiteAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async history() {
      calls += 1;
      const r = parseUpdateHistory(data.history);
      if (!r) throw new Error("시험 업데이트 이력 화면이 없음");
      return r;
    },
    async sub(url) {
      calls += 1;
      const s = data.subs[url.split("/").pop() ?? ""];
      if (!s) throw new Error(`받아 둔 별지가 없음: ${url}`);
      return Array.isArray(s) ? s : parseSubXlsx(s);
    },
  };
}
