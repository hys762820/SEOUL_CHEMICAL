// 이 파일은 네이버 뉴스의 "실제 구현" 역할을 한다.
// NAVER API HUB 뉴스 검색에 실제로 요청을 보내고, 받은 결과를 다듬어 돌려준다.
// 키는 서버에서만 읽으며 화면(브라우저)으로 보내지 않는다.

import { parseNaverResponse, type NaverNewsAdapter, type NaverRawResponse } from "./types";

const ENDPOINT = "https://naverapihub.apigw.ntruss.com/search/v1/news";

export function createRealNaverNews(clientId: string, clientSecret: string): NaverNewsAdapter {
  return {
    mode: "real",
    async search(query, options = {}) {
      const display = Math.min(Math.max(options.display ?? 100, 1), 100);
      const params = new URLSearchParams({
        query,
        display: String(display),
        sort: options.sort ?? "date",
      });

      const res = await fetch(`${ENDPOINT}?${params}`, {
        headers: {
          "X-NCP-APIGW-API-KEY-ID": clientId,
          "X-NCP-APIGW-API-KEY": clientSecret,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000), // 10초 안에 답이 없으면 포기
      });

      if (!res.ok) {
        // 오류 내용에 키가 섞이지 않도록 상태 번호만 남긴다.
        throw new Error(`네이버 뉴스 검색 실패 (응답 ${res.status}, 검색어 "${query}")`);
      }

      const raw = (await res.json()) as NaverRawResponse;
      return parseNaverResponse(raw);
    },
  };
}
