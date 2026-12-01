// 이 파일은 KOTRA 단신속보뉴스의 "실제 구현" 역할을 한다.
// 공공데이터포털(apis.data.go.kr)에 최신 소식을 한 쪽(100건)씩 요청한다.
// 전체 목록은 최신순이 아니라 나라별로 묶여 오므로, 제목 검색(search1)에 "[중국]"처럼 나라 표시를 넣어
// 나라마다 최신 100건을 받는다. 날짜는 받은 뒤 걸러 낸다. 키는 서버에서만 읽으며 화면(브라우저)으로 보내지 않는다.

import { encodeServiceKey, fetchDataGoKrJson } from "../data-go-kr/fetch";
import { parseKotraResponse, type KotraNewsAdapter, type KotraRawResponse } from "./types";

const ENDPOINT = "https://apis.data.go.kr/B410001/shortBreakingNews/shortBreakingNews";
export const KOTRA_PAGE_SIZE = 100;

export function createRealKotraNews(serviceKey: string): KotraNewsAdapter {
  const keyParam = encodeServiceKey(serviceKey);

  return {
    mode: "real",
    async listLatestByCountry(country) {
      const params = new URLSearchParams({
        type: "json",
        numOfRows: String(KOTRA_PAGE_SIZE),
        pageNo: "1",
        search1: `[${country}]`, // 제목 앞의 나라 표시 (예: "[중국] 테슬라, ...")
      });
      // 일시적 오류는 최대 3번까지 다시 시도한다.
      const raw = await fetchDataGoKrJson<KotraRawResponse>(
        `${ENDPOINT}?serviceKey=${keyParam}&${params}`,
        `KOTRA 단신속보뉴스 (${country})`,
      );
      return parseKotraResponse(raw);
    },
  };
}
