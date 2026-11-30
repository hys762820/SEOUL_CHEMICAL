// 어떤 구현을 쓸지 고른다. OPENAI_API_KEY 가 없으면 샘플 구현이 동작한다. 서버에서만 부른다.
// 환경 변수: OPENAI_API_KEY (필수), OPENAI_MODEL (선택)

import { createOpenAiPhoneLookup } from "./openai";
import { samplePhoneLookup } from "./sample";
import type { PhoneLookup } from "./types";

/** OpenAI 웹 검색 안내 문서가 새 연동에 권하는 모델. 비용에 따라 OPENAI_MODEL 로 바꾼다. */
const DEFAULT_MODEL = "gpt-6.2-astra";

export function getPhoneLookup(): PhoneLookup {
  const apiKey = process.env.OPENAI_API_KEY;
  return apiKey ? createOpenAiPhoneLookup(apiKey, process.env.OPENAI_MODEL || DEFAULT_MODEL) : samplePhoneLookup;
}
