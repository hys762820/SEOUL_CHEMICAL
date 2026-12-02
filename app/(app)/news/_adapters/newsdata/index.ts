// 이 파일은 NewsData.io(해외 뉴스) 연결을 고르는 역할을 한다.
// .env.local 에 NEWSDATA_API_KEY 가 있으면 실제 NewsData.io 를, 없으면 샘플(가짜 기사)을 쓴다.
// 다른 파일은 이 파일의 getNewsDataAdapter() 만 부른다.

import { createRealNewsData } from "./real";
import { sampleNewsData } from "./sample";
import type { NewsDataAdapter } from "./types";

export type { NewsDataAdapter, NewsDataItem } from "./types";

export function getNewsDataAdapter(): NewsDataAdapter {
  const key = process.env.NEWSDATA_API_KEY;
  return key ? createRealNewsData(key) : sampleNewsData;
}
