// 이 파일은 NewsData.io(해외 뉴스)의 "실제 구현" 역할을 한다.
// NewsData.io 최신 뉴스 API에 영어 기사(중국 원문 뉴스는 중국어 기사)를, 제목·본문 검색(q) 또는 제목 검색(qInTitle)으로 요청한다.
// 무료 요금제는 최근 48시간 기사만, 한 번에 10건까지 준다. 다음 쪽은 nextPage 로 받는다.
// 키는 서버에서만 읽으며 화면(브라우저)으로 보내지 않는다.

import { parseNewsDataResponse, type NewsDataAdapter, type NewsDataRawResponse } from "./types";

const ENDPOINT = "https://newsdata.io/api/1/latest";

export function createRealNewsData(apiKey: string): NewsDataAdapter {
  return {
    mode: "real",
    async search(query, page, options) {
      // 제목에서만 찾으면(qInTitle) 본문에 지나가듯 나온 기사(예: 반도체 수출 통제)가 덜 섞인다
      const params = new URLSearchParams({
        apikey: apiKey,
        [options?.inTitle ? "qInTitle" : "q"]: query,
        language: options?.language ?? "en",
        removeduplicate: "1",
      });
      if (page) params.set("page", page);

      const res = await fetch(`${ENDPOINT}?${params}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000), // 15초 안에 답이 없으면 포기
      });

      let raw: NewsDataRawResponse = {};
      try {
        raw = (await res.json()) as NewsDataRawResponse;
      } catch {
        // 응답이 JSON 이 아니면 아래에서 실패로 처리한다.
      }

      if (!res.ok || raw.status !== "success") {
        // 오류 내용에 키가 섞이지 않도록 주소는 남기지 않는다.
        const message = !Array.isArray(raw.results) ? raw.results?.message : undefined;
        throw new Error(`NewsData 검색 실패 (응답 ${res.status}, 검색어 ${query}${message ? `, ${message}` : ""})`);
      }

      return parseNewsDataResponse(raw);
    },
  };
}
