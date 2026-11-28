import Anthropic from "@anthropic-ai/sdk";
import { CONDITION_KEYS, type Condition, type Summarizer, type SummaryInput, type SummaryOutput } from "./types";

/**
 * Claude API로 공고서를 요약한다.
 * - 답은 정해진 JSON 모양으로만 받는다(structured outputs).
 * - 참가 가능 여부는 판정시키지 않는다. 담당자가 근거 문장을 보고 판단한다.
 */

const SYSTEM = `당신은 화학제품 유통 회사의 입찰 담당자를 돕습니다. 담당자는 나라장터 물품 입찰 공고서를 하나하나 열어 참가 조건을 확인하는데, 공고가 많아 시간이 많이 듭니다. 당신이 조건을 항목별로 뽑아 주면 담당자가 그것을 보고 참가할지 직접 판단합니다.

지킬 것:
- 참가할 수 있는지 없는지는 판정하지 마세요. 회사의 소재지, 면허, 실적을 당신은 모르고, 판단은 담당자의 일입니다. 공고서에 적힌 조건만 옮기세요.
- 각 항목의 summary 는 담당자가 바로 읽을 수 있게 한두 문장으로 씁니다. 날짜, 지역 이름, 기간(예: 공고일 전일부터), 숫자는 빠뜨리지 말고 그대로 적습니다.
- quote 는 그 요약의 근거가 되는 공고서 문장을 고치지 않고 그대로 옮깁니다. 담당자가 원문에서 찾아 대조할 때 씁니다. 길면 핵심 한두 문장만 옮깁니다.
- 공고서에 그 항목에 대한 내용이 없으면 summary 와 quote 를 빈 문자열로 둡니다. 추측해서 채우지 마세요. 빈 칸이 틀린 내용보다 낫습니다.

항목:
- region: 지역 제한(본점·주된 영업소 소재지, 기준일)
- license: 업종·등록·면허(입찰참가자격 등록 세부품명, 유해화학물질 관련 허가, 제조·공급 조건)
- certificate: 필요한 확인서(소기업·소상공인, 중소기업, 직접생산확인 등)
- delivery: 납품 기한, 납품 장소, 분할 납품 여부
- quantity: 구매 수량과 단위. 품목이 여러 개면 품목별로 적습니다
- award: 낙찰자 결정 방식(적격심사, 최저가, 낙찰하한율 등)
- joint: 공동수급(공동계약) 허용 여부
- other: 위에 들지 않지만 참가 여부에 영향을 주는 조건(실적 제한, 입찰보증금 특이사항 등)

tons: 대상 품목의 총 구매 수량을 톤으로 적습니다. kg 은 1,000으로 나눕니다. 공고서에 톤이나 kg 수량이 분명히 적혀 있을 때만 적고, '1식'처럼 무게를 알 수 없거나 여러 품목이 섞여 대상 품목의 양을 가를 수 없으면 null 로 둡니다. tons_quote 에는 그 수량이 적힌 문장을 그대로 옮깁니다.`;

const conditionSchema = {
  type: "object",
  properties: { summary: { type: "string" }, quote: { type: "string" } },
  required: ["summary", "quote"],
  additionalProperties: false,
} as const;

const SCHEMA = {
  type: "object",
  properties: {
    ...Object.fromEntries(CONDITION_KEYS.map((key) => [key, conditionSchema])),
    tons: { anyOf: [{ type: "number" }, { type: "null" }] },
    tons_quote: { type: "string" },
  },
  required: [...CONDITION_KEYS, "tons", "tons_quote"],
  additionalProperties: false,
};

export function createClaudeSummarizer(apiKey: string): Summarizer {
  const client = new Anthropic({ apiKey });

  return {
    mode: "real",
    async summarize(input: SummaryInput): Promise<SummaryOutput> {
      const intro = `공고명: ${input.noticeName}\n대상 품목: ${input.itemName ?? "알 수 없음"}\n\n아래 공고서에서 참가 조건을 항목별로 뽑아 주세요.`;
      // 글자가 안 뽑힌 PDF(스캔본)는 파일째로 앞에 붙이고, 뽑힌 글자는 뒤에 붙인다.
      const content: Anthropic.ContentBlockParam[] = [
        ...(input.pdfs ?? []).map(
          (pdf): Anthropic.ContentBlockParam => ({ type: "document", title: pdf.name, source: { type: "base64", media_type: "application/pdf", data: pdf.base64 } }),
        ),
        { type: "text", text: input.text ? `${intro}\n\n<공고서>\n${input.text}\n</공고서>` : intro },
      ];

      let response: Anthropic.Message;
      try {
        response = await client.messages.create({
          model: input.model,
          max_tokens: 8000,
          system: SYSTEM,
          messages: [{ role: "user", content }],
          output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
        });
      } catch (error) {
        if (error instanceof Anthropic.AuthenticationError) throw new Error("Claude API 키가 맞지 않습니다(ANTHROPIC_API_KEY).");
        if (error instanceof Anthropic.RateLimitError) throw new Error("Claude API 요청이 너무 많습니다. 잠시 뒤 다시 눌러 주세요.");
        if (error instanceof Anthropic.BadRequestError) throw new Error(`Claude API가 요청을 받지 않았습니다: ${error.message.slice(0, 200)}`);
        if (error instanceof Anthropic.APIError) throw new Error(`Claude API 오류 ${error.status ?? ""}: ${error.message.slice(0, 200)}`);
        throw new Error("Claude API에 연결하지 못했습니다.");
      }

      if (response.stop_reason === "refusal") throw new Error("AI가 이 공고서의 요약을 거절했습니다. 공고서를 직접 확인해 주세요.");
      if (response.stop_reason === "max_tokens") throw new Error("요약이 너무 길어 끝까지 받지 못했습니다.");

      const text = response.content.find((block): block is Anthropic.TextBlock => block.type === "text")?.text ?? "";
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new Error("AI의 답을 읽지 못했습니다.");
      }

      const conditions: Condition[] = CONDITION_KEYS.map((key) => {
        const value = (parsed[key] ?? {}) as { summary?: unknown; quote?: unknown };
        return { key, summary: typeof value.summary === "string" ? value.summary.trim() : "", quote: typeof value.quote === "string" ? value.quote.trim() : "" };
      });
      const tons = typeof parsed.tons === "number" && Number.isFinite(parsed.tons) && parsed.tons > 0 ? parsed.tons : null;

      return {
        conditions,
        tons,
        tonsQuote: typeof parsed.tons_quote === "string" ? parsed.tons_quote.trim() : "",
        model: response.model,
        inputTokens: response.usage.input_tokens ?? null,
        outputTokens: response.usage.output_tokens ?? null,
      };
    },
  };
}
