"use server";

// 이 파일은 뉴스 대화창(뉴스에게 묻기)에서 질문을 보냈을 때 부르는 서버 동작 역할을 한다.
// 순서: 로그인·허용 목록 확인 → 질문 검사 → 오늘 질문 수 확인(하루 30번) → 저장된 해외·KOTRA 기사 읽기
//       → Claude 에게 묻기(목록에 없으면 허용한 사이트에서 인터넷 검색) → 질문 기록(AI 사용량·비용 포함) → 답 돌려주기
// 네이버 기사는 AI 에 넣지 않는다.

import { requireAllowedUser } from "@/lib/auth/session";
import { getNewsChat, usageFromError, type ChatUsage, type WebSource } from "../_adapters/news-chat";
import {
  buildChatContext,
  CHAT_ALLOWED_DOMAINS,
  CHAT_DAILY_LIMIT,
  CHAT_QUESTION_MAX,
  CHAT_ZH_DOMAINS,
  NEWS_CHAT_ENABLED,
  countsTowardLimit,
  chatFriendlyError,
  chatInstructions,
  citedArticles,
  cleanHistory,
  withChineseRequest,
  ZH_ONLY_CONTEXT,
  numberArticles,
  type ChatArticle,
} from "./chat";
import { countTodayQuestions, logQuestion } from "./chat-store";
import { loadArticlesForChat } from "./screen-data";
import { formatSeoulDate } from "./text";

export type ChatReply =
  | {
      ok: true;
      text: string;
      articles: ChatArticle[]; // 답에서 [번호]로 가리킨 저장된 기사
      webSources: WebSource[]; // 인터넷에서 찾은 출처
      usedWeb: boolean;
      chinese: boolean; // 중국어 원문 사이트에서만 찾았는지
      mode: "real" | "sample";
      remaining: number | null; // 오늘 남은 질문 수
    }
  | { ok: false; message: string; remaining?: number | null };

/** 화면과 똑같이 거른 해외·KOTRA 기사 (숨긴 기사·제외어·꺼 둔 품목 빼고). 못 읽으면 빈 목록으로 답한다. */
async function loadChatArticles(): Promise<ChatArticle[]> {
  const articles = await loadArticlesForChat().catch(() => []);
  return numberArticles(articles);
}

/**
 * wantChinese 가 true 이면 ("중국 원문 뉴스 전용") 중국어 원문 사이트(CHAT_ZH_DOMAINS)에서만 찾는다.
 * 질문에 "중국"이 있어도 자동으로 바꾸지 않는다 ("중국산 PVC 반덤핑"처럼 우리나라 소식이 필요한 질문도 있어서).
 */
export async function askNewsAction(question: unknown, history: unknown, wantChinese?: unknown): Promise<ChatReply> {
  const user = await requireAllowedUser();
  // 탭을 꺼 두었으면 질문을 받지 않는다 (화면에 없는 기능을 직접 불러도 AI 비용이 생기지 않게)
  if (!NEWS_CHAT_ENABLED) return { ok: false, message: "뉴스에게 묻기는 지금 사용하지 않습니다." };

  const q = typeof question === "string" ? question.trim() : "";
  if (q.length < 2) return { ok: false, message: "질문을 두 글자 이상 적어 주세요." };
  if (q.length > CHAT_QUESTION_MAX) return { ok: false, message: `질문은 ${CHAT_QUESTION_MAX}자까지 적을 수 있습니다.` };

  let used: number;
  try {
    used = await countTodayQuestions(user.email);
  } catch {
    return { ok: false, message: "질문 기록을 확인하지 못했습니다. 잠시 뒤 다시 보내 주세요." };
  }
  if (used >= CHAT_DAILY_LIMIT) {
    return { ok: false, message: `오늘 질문 ${CHAT_DAILY_LIMIT}번을 모두 썼습니다. 내일 다시 물어봐 주세요.`, remaining: 0 };
  }
  const remaining = CHAT_DAILY_LIMIT - used - 1;

  const chinese = wantChinese === true;
  const chat = getNewsChat();
  // 중국 원문 뉴스 전용일 때는 저장된 기사(영어·KOTRA)를 넣지 않는다. 중국어 원문만 근거로 쓰게.
  const list = chinese ? [] : await loadChatArticles();
  let usage: ChatUsage | undefined; // AI 사용량 (실패해도 그때까지 쓴 양을 기록한다)
  try {
    const answer = await chat.ask({
      instructions: chatInstructions(formatSeoulDate(new Date().toISOString())),
      context: chinese ? ZH_ONLY_CONTEXT : buildChatContext(list),
      history: cleanHistory(history),
      question: chinese ? withChineseRequest(q) : q,
      allowedDomains: chinese ? CHAT_ZH_DOMAINS : CHAT_ALLOWED_DOMAINS,
    });
    usage = answer.usage;
    if (!answer.text) throw new Error("빈 답을 받았습니다.");
    await logQuestion({ email: user.email, question: q, usedWeb: answer.usedWeb, ok: true, usage });
    return {
      ok: true,
      text: answer.text,
      articles: citedArticles(answer.text, list),
      webSources: answer.webSources,
      usedWeb: answer.usedWeb,
      chinese,
      mode: chat.mode,
      remaining,
    };
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    usage ??= usageFromError(e);
    await logQuestion({ email: user.email, question: q, usedWeb: (usage?.webSearches ?? 0) > 0, ok: false, error: raw.slice(0, 500), usage });
    // 비용이 거의 들지 않은 실패는 횟수에 세지 않으므로 남은 횟수를 하나 되돌려 보여 준다
    const left = countsTowardLimit(false, usage?.webSearches) ? remaining : remaining + 1;
    return { ok: false, message: `답을 받지 못했습니다. ${chatFriendlyError(raw)}`, remaining: left };
  }
}
