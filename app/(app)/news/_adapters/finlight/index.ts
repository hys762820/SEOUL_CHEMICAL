// 이 파일은 finlight(한국어 경제 뉴스) 연결을 고르는 역할을 한다.
// .env.local 에 FINLIGHT_API_KEY 가 있으면 실제 finlight 를, 없으면 샘플(가짜 기사)을 쓴다.
// 다른 파일은 이 파일의 getFinlightAdapter() 만 부른다.

import { createRealFinlight } from "./real";
import { sampleFinlight } from "./sample";
import type { FinlightAdapter } from "./types";

export type { FinlightAdapter, FinlightArticle, FinlightPage } from "./types";
export { finlightPressName } from "./types";
export { sampleFinlight } from "./sample";

export function getFinlightAdapter(): FinlightAdapter {
  const key = process.env.FINLIGHT_API_KEY;
  return key ? createRealFinlight(key) : sampleFinlight;
}
