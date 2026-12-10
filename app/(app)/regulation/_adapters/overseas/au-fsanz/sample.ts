// 샘플 구현: 사이트에 요청하지 않고 받아 둔 RSS 글자를 돌려준다(시험·dry-run 용). 304 흉내: notModified 에 넣은 RSS 는 "안 바뀜".

import { parseFsanzFeed, type FsanzFeedKey } from "./parse";
import type { FsanzAdapter } from "./types";

export function createFsanzSample(feeds: Partial<Record<FsanzFeedKey, string | Error>>, notModified: readonly FsanzFeedKey[] = []): FsanzAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async feed(key, cond) {
      calls += 1;
      if (notModified.includes(key)) return { notModified: true, cond: cond ?? { etag: null, lastModified: null } };
      const x = feeds[key];
      if (x instanceof Error) throw x;
      const items = x ? parseFsanzFeed(key, x) : null;
      if (!items) throw new Error(`시험 RSS 없음: ${key}`);
      return { notModified: false, cond: { etag: `"${key}-1"`, lastModified: null }, items };
    },
  };
}
