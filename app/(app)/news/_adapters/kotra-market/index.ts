// 이 파일은 KOTRA 해외시장뉴스 연결을 고르는 역할을 한다.
// .env.local 에 DATA_GO_KR_KEY 가 있으면 실제 공공데이터포털을, 없으면 샘플(가짜 기사)을 쓴다.
// (공공데이터포털에서 "대한무역투자진흥공사_해외시장뉴스" 활용신청이 되어 있어야 실제로 동작한다)

import { createRealKotraMarket } from "./real";
import { sampleKotraMarket } from "./sample";
import type { KotraMarketAdapter } from "./types";

export type { KotraMarketAdapter, KotraMarketItem } from "./types";
export { KOTRA_MARKET_PAGE_SIZE } from "./real";
export { sampleKotraMarket } from "./sample";

export function getKotraMarketAdapter(): KotraMarketAdapter {
  const key = process.env.DATA_GO_KR_KEY;
  return key ? createRealKotraMarket(key) : sampleKotraMarket;
}
