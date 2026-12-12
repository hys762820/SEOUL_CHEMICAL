// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면 글자를 돌려준다(시험·dry-run 용). 없는 목록·Error 는 실패로.

import { parseHsePage } from "./parse";
import type { HseAdapter, HseListKey } from "./types";

export function createHseSample(pages: Partial<Record<HseListKey, string | Error>>): HseAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async page(key) {
      calls += 1;
      const h = pages[key];
      if (h instanceof Error) throw h;
      const p = h ? parseHsePage(h) : null;
      if (!p) throw new Error(`시험 화면 없음: ${key}`);
      return p;
    },
  };
}
