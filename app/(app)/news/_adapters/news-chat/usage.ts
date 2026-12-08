// 이 파일은 뉴스 대화창이 AI 에 쓴 양(토큰·검색 횟수)을 모아 비용으로 바꾸는 역할을 한다.
// Claude API 응답마다 usage 를 더하고, 질문 하나가 끝나면 합계와 비용(달러)을 돌려준다.
// 답을 받지 못하고 실패해도 그때까지 쓴 양은 오류에 붙여 두어 기록에 남긴다 (usageFromError).

import type { ChatUsage } from "./types";

/**
 * 정가 (2026-12 기준, 100만 토큰당 달러). 요금이 바뀌면 여기만 고친다.
 * Claude Opus 5.5: 읽기 4, 쓰기 20, 캐시 읽기 0.2, 캐시 저장(5분) 5. 인터넷 검색 1,000번에 10달러.
 */
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  // 2026-12-06: AI 기사 판단을 Haiku 5.5 로 바꿈. 정가(100만 토큰당 달러, 안내문 10만 토큰 이하): 읽기 0.1, 쓰기 0.5. 캐시 읽기 0.1배·저장 1.25배
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};
const WEB_SEARCH_USD = 10 / 1000;

/** Claude API 응답의 usage 중 여기서 쓰는 칸 */
type ApiUsage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
};

/** 질문 하나 동안 쓴 양을 모으는 계산기 */
export class UsageMeter {
  private total = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0 };

  constructor(private readonly model: string) {}

  /** 응답 하나의 usage 를 더한다 */
  add(usage: ApiUsage | null | undefined) {
    if (!usage) return;
    this.total.input += usage.input_tokens ?? 0;
    this.total.output += usage.output_tokens ?? 0;
    this.total.cacheRead += usage.cache_read_input_tokens ?? 0;
    this.total.cacheWrite += usage.cache_creation_input_tokens ?? 0;
    this.total.searches += usage.server_tool_use?.web_search_requests ?? 0;
  }

  /** 지금까지의 합계와 비용 */
  result(): ChatUsage {
    const t = this.total;
    const p = PRICES[this.model];
    const tokenCost = p ? (t.input * p.input + t.output * p.output + t.cacheRead * p.cacheRead + t.cacheWrite * p.cacheWrite) / 1e6 : 0;
    return {
      model: this.model,
      inputTokens: t.input,
      outputTokens: t.output,
      cacheReadTokens: t.cacheRead,
      cacheWriteTokens: t.cacheWrite,
      webSearches: t.searches,
      costUsd: Math.round((tokenCost + t.searches * WEB_SEARCH_USD) * 1e5) / 1e5, // 소수 다섯째 자리까지
    };
  }
}

/** 실패한 질문에 붙여 둔 사용량을 꺼낸다. 없으면 undefined. */
export function usageFromError(error: unknown): ChatUsage | undefined {
  return error instanceof Error && "usage" in error ? (error as Error & { usage?: ChatUsage }).usage : undefined;
}

/** 오류에 사용량을 붙인다 (이미 붙어 있으면 그대로) */
export function attachUsage(error: unknown, usage: ChatUsage): unknown {
  if (error instanceof Error && !("usage" in error)) Object.assign(error, { usage });
  return error;
}
