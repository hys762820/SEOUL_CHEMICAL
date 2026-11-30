// 실제 구현. OpenAI Responses API 로 견적서 문구를 쓴다.
// 보내는 것은 품목·규격·수량과 배송 조건뿐이다. 직원이 읽고 고친 뒤 사용한다.

import type { QuoteText, QuoteWriter, QuoteWriterInput } from "./types";

type ResponseBody = {
  output?: { type: string; content?: { type: string; text?: string }[] }[];
};

function prompt(input: QuoteWriterInput): string {
  return [
    "제설제를 파는 회사가 아파트 관리사무소·관공서에 보내는 견적서의 문구를 한국어 존댓말로 써 주세요.",
    "intro 는 한두 문장의 인사말, remarks 는 '- '로 시작하는 안내 문장 2~5줄입니다.",
    "금액, 단가, 할인, 납품 날짜, 품질 보증처럼 아래 자료에 없는 약속은 쓰지 마세요.",
    '설명 없이 JSON 만 답하세요: {"intro":"","remarks":""}',
    `자료: ${JSON.stringify(input)}`,
  ].join("\n");
}

export function readQuoteText(text: string): QuoteText {
  const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Partial<QuoteText>;
  if (typeof parsed.intro !== "string" || typeof parsed.remarks !== "string") throw new Error("문구 형식이 다릅니다.");
  return { intro: parsed.intro.trim().slice(0, 500), remarks: parsed.remarks.trim().slice(0, 1500) };
}

export function createOpenAiQuoteWriter(apiKey: string, model: string): QuoteWriter {
  return {
    isSample: false,
    async write(input) {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, input: prompt(input) }),
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`OpenAI 응답 ${response.status}`);

      const body = (await response.json()) as ResponseBody;
      return readQuoteText(
        (body.output ?? [])
          .filter((item) => item.type === "message")
          .flatMap((item) => item.content ?? [])
          .filter((part) => part.type === "output_text")
          .map((part) => part.text ?? "")
          .join(""),
      );
    },
  };
}
