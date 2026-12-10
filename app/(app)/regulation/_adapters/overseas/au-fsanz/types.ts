// 호주·뉴질랜드 식품기준청(FSANZ) RSS 어댑터 인터페이스(2026-12-10, 102단계).

import type { FsanzFeedKey, FsanzItem } from "./parse";

export type { FsanzFeedKey, FsanzItem, FsanzRef, FsanzStage } from "./parse";

/** 조건부 요청용 지난 값(서버가 준 ETag·Last-Modified) */
export type FsanzCond = { etag: string | null; lastModified: string | null };
/** 304 면 notModified(본문 없음), 200 이면 글 목록과 새 ETag·Last-Modified */
export type FsanzFeedResult = { notModified: true; cond: FsanzCond } | { notModified: false; cond: FsanzCond; items: FsanzItem[] };

export interface FsanzAdapter {
  readonly mode: "sample" | "real";
  /** RSS 1번(조건부). 막히면 FsanzStopError 를 던지고 그날은 더 부르지 않는다 */
  feed(key: FsanzFeedKey, cond: FsanzCond | null): Promise<FsanzFeedResult>;
  readonly calls: number;
}
