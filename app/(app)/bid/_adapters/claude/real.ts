import Anthropic from "@anthropic-ai/sdk";
import { MAX_NOTES, SUMMARY_FIELDS, type Summarizer, type SummaryField, type SummaryInput, type SummaryOutput } from "./types";

/**
 * Claude API로 공고서를 요약한다.
 * - 답은 정해진 JSON 모양으로만 받는다(structured outputs).
 * - 문장이 아니라 칸마다 짧은 값으로 받는다. 화면이 표로 보여 준다.
 * - 참가 가능 여부는 판정시키지 않는다. 담당자가 근거 문장을 보고 판단한다.
 */

const SYSTEM = `당신은 화학제품 유통 회사의 입찰 담당자를 돕습니다. 담당자는 나라장터 물품 입찰 공고서를 하나하나 열어 조건을 확인하는데, 공고가 많아 시간이 많이 듭니다. 당신이 공고서에서 조건을 뽑아 정해진 칸에 채워 주면, 화면이 그것을 표로 보여 주고 담당자가 표만 보고 참가할지 판단합니다.

담당자는 표를 훑어보므로 문장이 아니라 값이 필요합니다.

value 쓰는 법:
- 한 줄, 되도록 25자 안쪽의 짧은 구절로 씁니다. "~해야 합니다", "~입니다" 같은 서술어와 법령 이름은 빼고 핵심 값만 남깁니다. 여러 요소는 ' · '로 잇습니다.
- 날짜, 지역 이름, 기간, 숫자와 단위는 공고서에 적힌 그대로 옮깁니다.
- 공고서에서 그 칸의 내용을 찾지 못하면 빈 문자열로 둡니다. 추측해서 채우지 마세요. 빈 칸이 틀린 내용보다 낫습니다.
- '없음'은 공고서가 그 조건이 없다고 분명히 적었을 때만 씁니다(예: "지역제한 없음", "실적 제한 없음"). 언급이 없을 뿐이면 빈 문자열입니다. '없음'을 쓸 때는 그렇게 적힌 문장을 quote 에 반드시 옮기고, 옮길 문장이 없으면 '없음'이 아니라 빈 문자열입니다. 담당자에게 "조건이 없다"와 "공고서에서 못 찾았다"는 전혀 다른 뜻입니다.
- 공고서 안에서 서로 다른 내용이 적혀 있으면 둘 다 짧게 적고 끝에 '(원문 확인)'을 붙입니다.

quote 쓰는 법:
- 그 값의 근거가 되는 공고서 문장을 고치지 않고 그대로 옮깁니다. 담당자가 원문에서 찾아 대조할 때 씁니다. 길면 핵심 한두 문장만 옮깁니다. value 가 빈 문자열이면 quote 도 빈 문자열입니다.

참가할 수 있는지 없는지는 판정하지 마세요. 회사의 소재지, 면허, 실적을 당신은 모르고, 판단은 담당자의 일입니다.

칸:
${SUMMARY_FIELDS.map((field) => `- ${field.key} (${field.label}): ${field.guide}`).join("\n")}

notes: 위 칸에 들지 않지만 참가 여부나 원가에 영향을 주는 특이사항을 짧은 줄로 ${MAX_NOTES}개까지 적습니다. 예: '긴급 공고', '2026.1.1. 이후 수입분만', '품질검사 비용 업체 부담(250톤당 1회)', '예산 확정 전 계약'. 모든 공고에 들어가는 일반 조항(청렴계약, 부정당업자 제재, 시방서 숙지 책임, 4대 보험 완납증명 등)과, 화면에 따로 나오는 입찰 일정·기초금액·예정가격 방식은 적지 않습니다. 없으면 빈 배열입니다.

tons: 대상 품목의 총 구매 수량을 톤으로 적습니다. kg 은 1,000으로 나눕니다. 공고서에 톤이나 kg 수량이 분명히 적혀 있을 때만 적고, '1식'처럼 무게를 알 수 없거나 여러 품목이 섞여 대상 품목의 양을 가를 수 없으면 null 로 둡니다. tons_quote 에는 그 수량이 적힌 문장을 그대로 옮깁니다.`;

const fieldSchema = {
  type: "object",
  properties: { value: { type: "string" }, quote: { type: "string" } },
  required: ["value", "quote"],
  additionalProperties: false,
} as const;

const FIELD_KEYS = SUMMARY_FIELDS.map((field) => field.key);

const SCHEMA = {
  type: "object",
  properties: {
    ...Object.fromEntries(FIELD_KEYS.map((key) => [key, fieldSchema])),
    notes: { type: "array", items: { type: "string" } },
    tons: { anyOf: [{ type: "number" }, { type: "null" }] },
    tons_quote: { type: "string" },
  },
  required: [...FIELD_KEYS, "notes", "tons", "tons_quote"],
  additionalProperties: false,
};

export function createClaudeSummarizer(apiKey: string): Summarizer {
  const client = new Anthropic({ apiKey });

  return {
    mode: "real",
    async summarize(input: SummaryInput): Promise<SummaryOutput> {
      const intro = `공고명: ${input.noticeName}\n대상 품목: ${input.itemName ?? "알 수 없음"}\n\n아래 공고서에서 조건을 뽑아 칸을 채워 주세요.`;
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

      const fields: SummaryField[] = FIELD_KEYS.map((key) => {
        const cell = (parsed[key] ?? {}) as { value?: unknown; quote?: unknown };
        const value = typeof cell.value === "string" ? cell.value.replace(/\s+/g, " ").trim() : "";
        const quote = value && typeof cell.quote === "string" ? cell.quote.trim() : "";
        // 근거 문장 없이 '없음'이라고 한 칸은 AI가 짐작한 것이라 비운다. '조건이 없다'와 '못 찾았다'를 섞지 않는다.
        if (value === "없음" && !quote) return { key, value: "", quote: "" };
        return { key, value, quote };
      });
      const notes = Array.isArray(parsed.notes)
        ? parsed.notes.filter((note): note is string => typeof note === "string" && note.trim() !== "").map((note) => note.replace(/\s+/g, " ").trim()).slice(0, MAX_NOTES)
        : [];
      const tons = typeof parsed.tons === "number" && Number.isFinite(parsed.tons) && parsed.tons > 0 ? parsed.tons : null;

      return {
        fields,
        notes,
        tons,
        tonsQuote: typeof parsed.tons_quote === "string" ? parsed.tons_quote.trim() : "",
        model: response.model,
        inputTokens: response.usage.input_tokens ?? null,
        outputTokens: response.usage.output_tokens ?? null,
      };
    },
  };
}
