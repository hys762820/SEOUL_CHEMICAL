// 어떤 구현을 쓸지 고른다. OPENAI_API_KEY 가 없으면 샘플 구현이 동작한다. 서버에서만 부른다.

import { createOpenAiQuoteWriter } from "./openai";
import { sampleQuoteWriter } from "./sample";
import type { QuoteWriter } from "./types";

const DEFAULT_MODEL = "gpt-6.2-astra";

export function getQuoteWriter(): QuoteWriter {
  const apiKey = process.env.OPENAI_API_KEY;
  return apiKey ? createOpenAiQuoteWriter(apiKey, process.env.OPENAI_MODEL || DEFAULT_MODEL) : sampleQuoteWriter;
}
