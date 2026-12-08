// 어떤 구현을 쓸지 고른다. ANTHROPIC_API_KEY 가 없으면 샘플 구현이 동작한다. 서버에서만 부른다.
// 환경 변수: ANTHROPIC_API_KEY (입찰·뉴스와 같은 키), QUOTE_LOOKUP_MODEL (선택)

import { createClaudePhoneLookup } from "./claude";
import { samplePhoneLookup } from "./sample";
import type { PhoneLookup } from "./types";

/** 기본 모델(2026-12-08 PM 권장: 비용이 낮은 Haiku 5.5). 정확도가 더 필요하면 QUOTE_LOOKUP_MODEL 로 바꾼다(예: claude-sonnet-5-5, claude-opus-5-5). */
const DEFAULT_MODEL = "claude-haiku-5-5";

export function getPhoneLookup(): PhoneLookup {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  return apiKey ? createClaudePhoneLookup(apiKey, process.env.QUOTE_LOOKUP_MODEL?.trim() || DEFAULT_MODEL) : samplePhoneLookup;
}
