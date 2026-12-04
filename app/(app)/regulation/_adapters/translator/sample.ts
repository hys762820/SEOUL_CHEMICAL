// 키가 없을 때의 구현: 번역하지 않는다. 샘플 번역을 지어내 저장하지 않도록 늘 "키 없음" 실패를 낸다.
// 화면은 번역이 없으면 원문 제목만 보여 준다.

import { TranslateError, type TitleTranslator } from "./types";

export function createNoKeyTranslator(model: string): TitleTranslator {
  return {
    mode: "none",
    model,
    async translateBatch(): Promise<(string | null)[]> {
      throw new TranslateError("no_key", "ANTHROPIC_API_KEY 가 없어 번역하지 않습니다");
    },
  };
}
