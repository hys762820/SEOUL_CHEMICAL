// 이 파일은 네이버 뉴스 연결을 고르는 역할을 한다.
// .env.local 에 NAVER_CLIENT_ID 와 NAVER_CLIENT_SECRET 이 둘 다 있으면 실제 네이버를,
// 하나라도 없으면 샘플(가짜 기사)을 쓴다. 다른 파일은 이 파일의 getNaverNewsAdapter() 만 부른다.

import { createRealNaverNews } from "./real";
import { sampleNaverNews } from "./sample";
import type { NaverNewsAdapter } from "./types";

export type { NaverNewsAdapter, NaverNewsItem } from "./types";

export function getNaverNewsAdapter(): NaverNewsAdapter {
  const id = process.env.NAVER_CLIENT_ID;
  const secret = process.env.NAVER_CLIENT_SECRET;
  return id && secret ? createRealNaverNews(id, secret) : sampleNaverNews;
}
