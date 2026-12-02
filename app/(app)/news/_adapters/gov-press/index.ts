// 이 파일은 정부 보도자료 연결을 고르는 역할을 한다.
// 부처 RSS 는 키가 필요 없어 언제나 실제 구현을 쓴다. 샘플(sampleGovPress)은 자동 테스트와,
// 아직 한 번도 수집하지 않은 화면에서만 쓴다. 다른 파일은 이 파일의 getGovPressAdapter() 만 부른다.

import { createRealGovPress } from "./real";

export type { GovFeed, GovPressAdapter, GovPressItem } from "./types";
export { sampleGovPress } from "./sample";

export function getGovPressAdapter() {
  return createRealGovPress();
}
