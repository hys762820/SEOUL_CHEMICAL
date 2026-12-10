// 샘플 구현: 사이트에 요청하지 않고 받아 둔 사이트맵·상세 화면 글자를 돌려준다(시험·dry-run 용). 상세가 Error 면 그 요청 실패로 던진다.

import { isBlockedVbplPath, parseSitemap, parseVbplDetail } from "./parse";
import type { VbplAdapter } from "./types";

export function createVbplSample(data: { sitemaps: string[]; details: Record<string, string | Error> }): VbplAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async centralSitemap() {
      calls += 1 + data.sitemaps.length; // 실제와 같은 수(색인 1 + 파일마다 1)
      return data.sitemaps.flatMap(parseSitemap);
    },
    async detail(url) {
      if (isBlockedVbplPath(url)) throw new Error(`막힌 주소라 부르지 않음: ${url}`);
      calls += 1;
      const d = data.details[url];
      if (d instanceof Error) throw d;
      return d ? parseVbplDetail(d) : null;
    },
  };
}
