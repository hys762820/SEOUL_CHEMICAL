// 이 파일은 뉴스 대화창의 "샘플 구현" 역할을 한다.
// ANTHROPIC_API_KEY 가 없을 때 쓴다. 실제 AI 를 부르지 않고 정해 둔 모의 답을 돌려준다.

import type { NewsChatAdapter } from "./types";

export const sampleNewsChat: NewsChatAdapter = {
  mode: "sample",
  async ask({ question, context }) {
    const hasArticle = /^\[1\]/m.test(context);
    return {
      text: [
        `(모의 답변) "${question.slice(0, 40)}"에 대한 예시 답입니다.`,
        hasArticle
          ? "- 저장된 기사 중 첫 번째 기사를 예시로 가리킵니다 [1]."
          : "- 지금은 저장된 해외·KOTRA 기사가 없어 가리킬 기사가 없습니다.",
        "- 실제 답은 .env.local 에 ANTHROPIC_API_KEY 를 넣으면 나옵니다.",
      ].join("\n"),
      webSources: [
        { title: "예시 출처 (샘플)", url: "https://www.example.com/" },
        {
          title: "尿素出口配额正式下发（示例）",
          url: "https://www.example.com/zh",
          chinese: true,
          titleKo: "요소 수출 쿼터 정식 배정 (예시)",
        },
      ],
      usedWeb: false,
    };
  },
};
