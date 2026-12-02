// 이 파일은 뉴스 대화창의 AI 사용량·비용 계산이 맞는지 확인하는 자동 테스트 역할을 한다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import { attachUsage, usageFromError, UsageMeter } from "../_adapters/news-chat/usage";

describe("AI 사용량과 비용", () => {
  it("여러 응답의 사용량을 더하고 정가로 비용을 계산한다", () => {
    const meter = new UsageMeter("claude-opus-5-5");
    // 첫 응답: 읽기 30,000 / 쓰기 1,500 / 캐시 저장 8,000 / 검색 3번
    meter.add({ input_tokens: 30_000, output_tokens: 1_500, cache_creation_input_tokens: 8_000, server_tool_use: { web_search_requests: 3 } });
    // 이어 받은 응답: 읽기 10,000 / 쓰기 500 / 캐시 읽기 8,000 / 검색 1번
    meter.add({ input_tokens: 10_000, output_tokens: 500, cache_read_input_tokens: 8_000, server_tool_use: { web_search_requests: 1 } });
    meter.add(null); // 사용량이 없는 응답은 건너뛴다
    const u = meter.result();
    expect(u).toMatchObject({ inputTokens: 40_000, outputTokens: 2_000, cacheReadTokens: 8_000, cacheWriteTokens: 8_000, webSearches: 4 });
    // 40,000×4 + 2,000×20 + 8,000×0.2 + 8,000×5 = 241,600 → 0.2416달러, 검색 4번 0.04달러
    expect(u.costUsd).toBeCloseTo(0.2816, 5);
  });

  it("요금표에 없는 모델은 토큰 비용을 0으로 두고 검색 비용만 센다", () => {
    const meter = new UsageMeter("unknown-model");
    meter.add({ input_tokens: 1_000, output_tokens: 1_000, server_tool_use: { web_search_requests: 2 } });
    expect(meter.result().costUsd).toBeCloseTo(0.02, 5);
  });

  it("실패한 질문도 그때까지 쓴 양을 오류에 붙여 꺼낼 수 있다", () => {
    const meter = new UsageMeter("claude-opus-5-5");
    meter.add({ input_tokens: 1_000, output_tokens: 0 });
    const err = attachUsage(new Error("overloaded"), meter.result());
    expect(usageFromError(err)?.inputTokens).toBe(1_000);
    expect(usageFromError(new Error("다른 오류"))).toBeUndefined();
  });
});
