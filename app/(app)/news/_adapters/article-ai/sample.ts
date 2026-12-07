// 이 파일은 "AI 기사 판단"의 샘플 구현 역할을 한다.
// ANTHROPIC_API_KEY 가 없을 때 쓴다. 판단을 지어내지 않고 아무것도 하지 않는다(모두 null, 같은 기사 없음).
// 그러면 화면은 AI 판단 없이 지금까지의 규칙(제외어·비슷한 제목 합치기)만으로 보인다.

import type { ArticleAi } from "./types";

export const sampleArticleAi: ArticleAi = {
  mode: "sample",
  async judge(items) {
    return { results: items.map(() => null), usd: 0 };
  },
  async findSameStory() {
    return { pairs: [], usd: 0 };
  },
  // 순위를 매기지 않는다. 화면은 규칙 순서(위험 신호 먼저) 그대로 보인다
  async rankHome() {
    return { ranking: [], usd: 0 };
  },
};
