// 이 파일은 KOTRA 단신속보뉴스 연결을 고르는 역할을 한다.
// .env.local 에 DATA_GO_KR_KEY 가 있으면 실제 공공데이터포털을, 없으면 샘플(가짜 소식)을 쓴다.
// 다른 파일은 이 파일의 getKotraNewsAdapter() 만 부른다.

import { createRealKotraNews } from "./real";
import { sampleKotraNews } from "./sample";
import type { KotraNewsAdapter } from "./types";

export type { KotraNewsAdapter, KotraNewsItem } from "./types";
export { KOTRA_PAGE_SIZE } from "./real";

export function getKotraNewsAdapter(): KotraNewsAdapter {
  const key = process.env.DATA_GO_KR_KEY;
  return key ? createRealKotraNews(key) : sampleKotraNews;
}
