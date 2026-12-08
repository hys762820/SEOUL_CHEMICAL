// 이 파일은 뉴스 대화창(뉴스에게 묻기) 연결의 "약속(인터페이스)" 역할을 한다.
// 실제 구현(real.ts, Claude API)과 샘플 구현(sample.ts)이 같은 모양으로 답을 돌려준다.

/** 대화 한 마디 */
export type ChatTurn = { role: "user" | "assistant"; text: string };

/** 인터넷 검색으로 찾은 출처 */
export type WebSource = {
  title: string; // 원래 제목 (중국어 원문이면 중국어 그대로)
  url: string;
  chinese?: boolean; // 중국어 원문 기사인지
  titleKo?: string; // 중국어 원문이면 한국어로 옮긴 제목
  cited?: boolean; // false 면 AI 가 출처로 표시하지 않은 검색 결과 페이지 (출처 표시가 빠졌을 때 대신 보여 준 것)
};

/** 대화창에 넘기는 것 */
export type ChatRequest = {
  instructions: string; // 답하는 규칙 (chat.ts 의 CHAT_INSTRUCTIONS)
  context: string; // 저장된 기사 목록 (번호가 붙은 글)
  history: ChatTurn[]; // 이전 대화 (오래된 것부터)
  question: string; // 이번 질문
  allowedDomains: string[]; // 인터넷 검색을 허용하는 사이트
};

/** 질문 하나에 AI 가 쓴 양과 그 비용 (모든 요청을 더한 것: 이어 받기, 다시 묻기, 중국어 제목 번역 포함) */
export type ChatUsage = {
  model: string;
  inputTokens: number; // 읽은 글 (질문, 기사 목록, 검색 결과)
  outputTokens: number; // 쓴 글 (생각 + 답)
  cacheReadTokens: number; // 저장(캐시)해 둔 기사 목록을 다시 읽은 양 (싸다)
  cacheWriteTokens: number; // 기사 목록을 저장(캐시)한 양
  webSearches: number; // 인터넷 검색 횟수
  costUsd: number; // 위 양을 정가로 계산한 비용 (달러). 실제 청구액과 조금 다를 수 있다
};

/** 대화창 답 */
export type ChatAnswer = {
  text: string; // 답 본문. 저장된 기사는 [번호] 로 가리킨다
  webSources: WebSource[]; // 인터넷에서 찾아 근거로 쓴 글
  usedWeb: boolean; // 인터넷 검색을 했는지
  usage?: ChatUsage; // 실제 구현만 채운다 (샘플은 비용이 없음)
};

export interface NewsChatAdapter {
  mode: "real" | "sample";
  ask(request: ChatRequest): Promise<ChatAnswer>;
}
