// 이 파일은 KOTRA 단신속보뉴스의 "실제 구현" 역할을 한다.
// 공공데이터포털(apis.data.go.kr)에 최신 소식을 한 쪽(100건)씩 요청한다.
// 날짜 검색(search2)을 하루씩 부르면 호출이 많아지므로 쓰지 않고, 날짜는 받은 뒤 걸러 낸다.
// 제목 검색(search1)도 쓰지 않는다. 키는 서버에서만 읽으며 화면(브라우저)으로 보내지 않는다.

import { encodeServiceKey, fetchDataGoKrJson } from "../data-go-kr/fetch";
import { parseKotraResponse, type KotraNewsAdapter, type KotraRawResponse } from "./types";

const ENDPOINT = "https://apis.data.go.kr/B410001/shortBreakingNews/shortBreakingNews";
export const KOTRA_PAGE_SIZE = 100;

export function createRealKotraNews(serviceKey: string): KotraNewsAdapter {
  const keyParam = encodeServiceKey(serviceKey);

  return {
    mode: "real",
    async listLatest(pageNo) {
      const params = new URLSearchParams({
        type: "json",
        numOfRows: String(KOTRA_PAGE_SIZE),
        pageNo: String(pageNo),
      });
      // 일시적 오류는 최대 3번까지 다시 시도한다.
      const raw = await fetchDataGoKrJson<KotraRawResponse>(
        `${ENDPOINT}?serviceKey=${keyParam}&${params}`,
        `KOTRA 단신속보뉴스 ${pageNo}쪽`,
      );
      return parseKotraResponse(raw);
    },
  };
}
