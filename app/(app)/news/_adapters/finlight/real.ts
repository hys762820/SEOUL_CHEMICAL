// 이 파일은 finlight 의 "실제 구현" 역할을 한다.
// POST https://api.finlight.me/v3/articles/search 에 JSON 으로 조건을 보내고, X-API-KEY 머리글에 키를 넣는다.
// (공식 TypeScript 연결 프로그램 finlight-client 4.x 의 코드로 확인, 2026-12-02. 새 패키지는 설치하지 않고 fetch 로 직접 부른다)
// 키는 서버에서만 읽으며 화면(브라우저)으로 보내지 않는다. 오류 문구에 키를 넣지 않는다.

import { parseFinlightResponse, type FinlightAdapter, type FinlightRawResponse } from "./types";

const ENDPOINT = "https://api.finlight.me/v3/articles/search";

export function createRealFinlight(apiKey: string): FinlightAdapter {
  return {
    mode: "real",
    async search({ query, languages, from, limit = 100, cursor }) {
      // 정한 값만 보낸다 (finlight 는 모르는 칸을 오류로 돌려준다)
      const body: Record<string, unknown> = { languages, limit, orderBy: "publishedAt", order: "desc" };
      if (query) body.query = query;
      if (from) body.from = from;
      if (cursor) body.cursor = cursor;

      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "X-API-KEY": apiKey, "Content-Type": "application/json", Accept: "application/json, application/problem+json" },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      const text = await res.text();
      if (res.status === 429) {
        throw new Error(
          /token limit/i.test(text)
            ? "finlight 이번 달 사용량을 다 썼습니다 (다음 달에 다시 받습니다)"
            : "finlight 요청이 너무 잦아 잠시 막혔습니다",
        );
      }
      if (res.status === 401 || res.status === 403) throw new Error(`finlight 인증 실패 (${res.status}): FINLIGHT_API_KEY 를 확인하세요`);
      if (!res.ok) throw new Error(`finlight 응답 오류 (${res.status}): ${text.slice(0, 200)}`);
      try {
        return parseFinlightResponse(JSON.parse(text) as FinlightRawResponse);
      } catch {
        throw new Error("finlight 응답을 읽을 수 없음");
      }
    },
  };
}
