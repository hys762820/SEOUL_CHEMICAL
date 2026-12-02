// 이 파일은 KOTRA 해외시장뉴스의 "실제 구현" 역할을 한다.
// 공공데이터포털에 나라(search1)와 기간(search4 시작일, search7 종료일)으로 기사를 요청한다.
// 품목 이름으로 찾을 때는 제목 검색(search2)을 나라 없이 쓴다.
// 단신속보뉴스와 같은 공공데이터포털 키(DATA_GO_KR_KEY)를 쓴다. 키는 서버에서만 읽는다.

import { encodeServiceKey, fetchDataGoKrJson } from "../data-go-kr/fetch";
import { parseKotraMarketResponse, type KotraMarketAdapter, type KotraMarketRawResponse } from "./types";

const ENDPOINT = "https://apis.data.go.kr/B410001/kotra_overseasMarketNews/ovseaMrktNews/ovseaMrktNews";
export const KOTRA_MARKET_PAGE_SIZE = 100;

export function createRealKotraMarket(serviceKey: string): KotraMarketAdapter {
  const keyParam = encodeServiceKey(serviceKey);

  return {
    mode: "real",
    async listByCountry(country, fromYmd, toYmd, pageNo) {
      const params = new URLSearchParams({
        type: "json",
        numOfRows: String(KOTRA_MARKET_PAGE_SIZE),
        pageNo: String(pageNo),
        search1: country,
        search4: fromYmd,
        search7: toYmd,
      });
      const raw = await fetchDataGoKrJson<KotraMarketRawResponse>(
        `${ENDPOINT}?serviceKey=${keyParam}&${params}`,
        `KOTRA 해외시장뉴스 (${country} ${pageNo}쪽)`,
      );
      return parseKotraMarketResponse(raw);
    },
    async searchTitle(word, fromYmd, toYmd) {
      const params = new URLSearchParams({
        type: "json",
        numOfRows: String(KOTRA_MARKET_PAGE_SIZE),
        pageNo: "1",
        search2: word, // 제목 검색
        search4: fromYmd,
        search7: toYmd,
      });
      const raw = await fetchDataGoKrJson<KotraMarketRawResponse>(
        `${ENDPOINT}?serviceKey=${keyParam}&${params}`,
        `KOTRA 해외시장뉴스 (제목 "${word}")`,
      );
      return parseKotraMarketResponse(raw);
    },
  };
}
