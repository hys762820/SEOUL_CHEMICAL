// 제목 번역 어댑터 고르기.
// 키 ANTHROPIC_API_KEY(입찰·뉴스와 같이 쓰는 팀 키)가 있으면 Claude API, 없으면 번역하지 않는 구현(원문만 보여 줌).
// 모델: REGULATION_TRANSLATE_MODEL(선택), 없으면 claude-haiku-5-5.

import { createClaudeTranslator } from "./real";
import { createNoKeyTranslator } from "./sample";
import type { TitleTranslator } from "./types";

export type { TitleTranslator, TranslateErrorKind } from "./types";
export { TranslateError } from "./types";

export const DEFAULT_TRANSLATE_MODEL = "claude-haiku-5-5";

export function translateModel(): string {
  return process.env.REGULATION_TRANSLATE_MODEL?.trim() || DEFAULT_TRANSLATE_MODEL;
}

export function hasTranslateKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export function getTitleTranslator(): TitleTranslator {
  const model = translateModel();
  return hasTranslateKey() ? createClaudeTranslator(model) : createNoKeyTranslator(model);
}
