// 이 파일은 "AI 기사 판단" 연결을 고르는 역할을 한다.
// .env.local 에 ANTHROPIC_API_KEY 가 있으면 실제 Claude API 를, 없으면 샘플(판단 안 함)을 쓴다.

import { createRealArticleAi } from "./real";
import { sampleArticleAi } from "./sample";
import type { ArticleAi } from "./types";

export type { ArticleAi, JudgeInput, JudgeOutput, RankInput, RankOutput, SamePair, StoryItem } from "./types";
export { validRanking } from "./pairs";
export { validPairs } from "./pairs";

export function getArticleAi(): ArticleAi {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? createRealArticleAi(key) : sampleArticleAi;
}
