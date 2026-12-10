// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면 글자를 돌려준다(시험·dry-run 용). 상세는 주소 또는 받아 둔 파일 이름으로 찾는다.

import { parseMhlwDetail, parseShinchaku } from "./parse";
import type { MhlwAdapter } from "./types";

export function createMhlwSample(data: { page: string; details: Record<string, string> }): MhlwAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async shinchaku() {
      calls += 1;
      const r = parseShinchaku(data.page);
      if (!r) throw new Error("시험 화면에 新着 칸이 없음");
      return r;
    },
    async detail(url) {
      calls += 1;
      const h = data.details[url] ?? data.details[`detail-${new URL(url).pathname.split("/").pop()}`];
      return h ? parseMhlwDetail(h) : null;
    },
  };
}
