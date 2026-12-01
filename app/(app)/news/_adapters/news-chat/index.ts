// 이 파일은 뉴스 대화창 연결을 고르는 역할을 한다.
// .env.local 에 ANTHROPIC_API_KEY 가 있으면 실제 Claude API 를, 없으면 샘플을 쓴다.

import { createRealNewsChat } from "./real";
import { sampleNewsChat } from "./sample";
import type { NewsChatAdapter } from "./types";

export type { ChatAnswer, ChatRequest, ChatTurn, ChatUsage, NewsChatAdapter, WebSource } from "./types";
export { usageFromError } from "./usage";

export function getNewsChat(): NewsChatAdapter {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? createRealNewsChat(key) : sampleNewsChat;
}
