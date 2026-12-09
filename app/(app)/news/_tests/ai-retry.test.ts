// 기사 판단이 실패한 제목만 더 강한 모델로 한 번 더 보내는지 확인한다 (2026-12-09).
// 실제 Claude API 는 부르지 않는다 (가짜 SDK).
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { model: string; content: string }[] = [];
let answer: (model: string, content: string) => { stop_reason: string; text: string };

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = {
      messages: {
        create: async (req: { model: string; messages: { content: string }[] }) => {
          const content = req.messages[0].content;
          calls.push({ model: req.model, content });
          const a = answer(req.model, content);
          return { stop_reason: a.stop_reason, content: [{ type: "text", text: a.text }], usage: { input_tokens: 10, output_tokens: 10 } };
        },
      },
    };
  },
}));

import { createRealArticleAi, MODEL, RETRY_MODEL } from "../_adapters/article-ai/real";

const ok = (translation: string) => ({ stop_reason: "end_turn", text: JSON.stringify({ relevant: false, reason: "생활 기사", translation }) });

describe("AI 기사 판단: 실패한 제목 다시 보내기", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it("기본 모델이 거절한 제목은 다시 보내 번역과 판단을 받는다", async () => {
    answer = (model, content) =>
      content.includes("尿素霜") && model === MODEL ? { stop_reason: "refusal", text: "" } : ok("요소 크림, 정말 보습될까?");
    const ai = createRealArticleAi("test-key");
    const { results } = await ai.judge(
      [
        { title: "尿素霜真能保湿？ 用错部位可能伤肤--健康·生活--人民网", kind: "중국 원문 뉴스 · 요소", translate: true },
        { title: "Urea prices rise", kind: "해외 품목 뉴스 · 요소", translate: true },
      ],
      ["요소"],
    );
    expect(results[0]).toEqual({ relevant: false, reason: "생활 기사", titleKo: "요소 크림, 정말 보습될까?" });
    expect(results[1]?.titleKo).toBe("요소 크림, 정말 보습될까?");
    // 거절된 제목만 RETRY_MODEL 로 한 번 더 갔다
    expect(calls.filter((c) => c.model === RETRY_MODEL).map((c) => c.content.includes("尿素霜"))).toEqual([true]);
  });

  it("번역이 필요한데 빈 번역이 오면 다시 보낸다", async () => {
    answer = (model) => (model === MODEL ? ok("") : ok("번역된 제목"));
    const { results } = await createRealArticleAi("test-key").judge([{ title: "Some title", kind: "해외 품목 뉴스 · 요소", translate: true }], ["요소"]);
    expect(results[0]?.titleKo).toBe("번역된 제목");
    expect(calls.map((c) => c.model)).toEqual([MODEL, RETRY_MODEL]);
  });

  it("기본 모델이 답하면 다시 보내지 않는다", async () => {
    answer = () => ok("제목");
    await createRealArticleAi("test-key").judge([{ title: "Some title", kind: "해외 품목 뉴스 · 요소", translate: true }], ["요소"]);
    expect(calls.map((c) => c.model)).toEqual([MODEL]);
  });

  it("다시 보낸 것도 실패하면 그 제목은 비워 두어 다음 수집 때 다시 한다", async () => {
    answer = (model, content) => (content.includes("bad") ? { stop_reason: "refusal", text: "" } : ok("제목"));
    const { results } = await createRealArticleAi("test-key").judge(
      [
        { title: "good", kind: "해외 품목 뉴스 · 요소", translate: true },
        { title: "bad", kind: "해외 품목 뉴스 · 요소", translate: true },
      ],
      ["요소"],
    );
    expect(results[0]?.titleKo).toBe("제목");
    expect(results[1]).toBeNull();
  });
});
