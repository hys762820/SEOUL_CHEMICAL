// 샘플 구현: 사이트에 요청하지 않고 받아 둔 목록 화면 글자를 돌려준다(시험·dry-run 용).

import { parseFertList } from "./parse";
import type { MaffAdapter } from "./types";

export function createMaffSample(html: string): MaffAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async fertList() {
      calls += 1;
      const rows = parseFertList(html);
      if (!rows) throw new Error("시험 목록 화면이 없음");
      return rows;
    },
  };
}
