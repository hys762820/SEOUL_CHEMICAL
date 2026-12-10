// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면·신구대조표 글자를 돌려준다(시험·dry-run 용).

import { parseKokujiList, parseNotices } from "./parse";
import type { JpCaaAdapter } from "./types";

export function createJpCaaSample(data: { notices?: string; kokuji?: string; tables?: Record<string, string | Error> }): JpCaaAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async notices() {
      calls += 1;
      return (data.notices && parseNotices(data.notices)) || [];
    },
    async kokuji() {
      calls += 1;
      return (data.kokuji && parseKokujiList(data.kokuji)) || [];
    },
    async tableText(url) {
      calls += 1;
      const t = data.tables?.[url];
      if (t instanceof Error) throw t;
      return t ?? "";
    },
  };
}
