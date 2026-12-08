// 이 파일은 해외 정부 발표(미국 관보·USTR·EU 집행위원회) 연결을 고르는 역할을 한다.
// 공개 API·RSS 라 키가 필요 없어 언제나 실제 구현을 쓴다. 샘플은 자동 테스트와 아직 수집 전인 화면에서만 쓴다.

import { createRealForeignGov } from "./real";

export type { ForeignGovAdapter, ForeignGovFeed, ForeignGovItem } from "./types";
export { sampleForeignGov } from "./sample";

export function getForeignGovAdapter() {
  return createRealForeignGov();
}
