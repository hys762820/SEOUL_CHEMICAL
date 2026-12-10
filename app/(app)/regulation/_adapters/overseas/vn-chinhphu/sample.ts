// 샘플 구현: 사이트에 요청하지 않고 받아 둔 화면 글자를 돌려준다(시험용). 상세가 Error 면 그 요청 실패로 던진다.

import { parseDraftDetail, parseDraftList, type DraftListPage } from "./parse";
import type { DraftAdapter } from "./types";

export function createDraftSample(data: { pages: string[]; details: Record<string, string | Error> }): DraftAdapter {
  let calls = 0;
  const page = (i: number): DraftListPage => {
    const p = parseDraftList(data.pages[i] ?? "");
    if (!p) throw new Error(`시험 목록 ${i + 1}쪽이 없음`);
    return p;
  };
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async firstPage() {
      calls += 1;
      return page(0);
    },
    async nextClosedPage(prev) {
      calls += 1;
      return page(prev.currentPage ?? 1);
    },
    async detail(id) {
      calls += 1;
      const d = data.details[id];
      if (d instanceof Error) throw d;
      return d ? parseDraftDetail(d, id) : null;
    },
  };
}
