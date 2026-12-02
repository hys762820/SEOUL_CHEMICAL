// 이 파일은 제목 번역 연결을 고르는 역할을 한다.
// .env.local 에 ANTHROPIC_API_KEY 가 있으면 실제 Claude API 를, 없으면 샘플을 쓴다.
// 다른 파일은 이 파일의 getTitleTranslator() 만 부른다.

import { createRealTranslator } from "./real";
import { sampleTranslator } from "./sample";
import type { TitleTranslator } from "./types";

export type { TitleTranslator } from "./types";
export { sampleTranslator } from "./sample";

export function getTitleTranslator(): TitleTranslator {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? createRealTranslator(key) : sampleTranslator;
}
