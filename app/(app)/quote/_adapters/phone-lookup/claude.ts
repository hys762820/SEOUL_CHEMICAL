// 실제 구현. Claude API 의 웹 검색 도구로 전화번호의 아파트 · 기관 · 기업(공장 · 사업장)을 찾는다.
// 외부로 보내는 것은 전화번호뿐이다. AI 답은 틀릴 수 있으므로 직원이 출처를 보고 고른다.
// 문서: https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool

import Anthropic from "@anthropic-ai/sdk";
import { formatPhone } from "../../_lib/format";
import type { PhoneCandidate, PhoneLookup } from "./types";

/** 검색 한 번에 기다리는 최대 시간. (화면에는 시간을 적지 않는다) */
const TIME_LIMIT_MS = 45_000;
/** 웹 검색이 길어 답이 중간에 멈추면(pause_turn) 이어서 받는 최대 횟수 */
const MAX_CONTINUES = 3;
/** 안전 기준으로 답을 거절하면 다른 모델로 다시 받는 기능을 쓰는 모델 */
const FALLBACK_MODELS = ["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"];

function prompt(phone: string): string {
  return [
    `대한민국 전화번호 또는 팩스번호 ${phone} 를 웹에서 검색해, 이 번호를 쓰는 곳의 상호와 주소를 찾아 주세요.`,
    "찾는 곳은 아파트 단지(관리사무소), 관공서 · 학교 등 기관, 또는 기업(회사 · 공장 · 사업장 · 대리점)입니다.",
    "회사 홈페이지의 회사소개 · 오시는 길, 업체 목록, 공공기관 공고, 입찰 · 조달 자료처럼 번호와 상호가 함께 적힌 페이지를 찾으세요.",
    "검색한 페이지에 이 번호가 실제로 적혀 있는 곳만 알려 주세요. 추측하지 마세요. 없으면 빈 목록입니다.",
    "name 은 정식 상호(예: ○○화학(주), △△아파트 관리사무소), sido 는 서울 · 경기처럼 짧게, sigungu 는 시/군/구, addressDetail 은 나머지 주소(도로명 우선), category 는 업종입니다.",
    '설명 없이 JSON 만 답하세요: {"candidates":[{"name":"","sido":"","sigungu":"","addressDetail":"","category":"","sourceUrl":""}]}',
    "sourceUrl 에는 번호를 확인한 페이지 주소를 적습니다. 후보는 최대 5개입니다.",
  ].join("\n");
}

/** AI 답에서 JSON 부분만 읽는다. 이름이나 출처가 없는 후보는 버린다. */
export function readCandidates(text: string): PhoneCandidate[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) return [];
  let list: unknown;
  try {
    list = (JSON.parse(text.slice(start, end + 1)) as { candidates?: unknown }).candidates;
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];

  return list.flatMap((entry) => {
    const value = (key: keyof PhoneCandidate) =>
      typeof entry?.[key] === "string" ? (entry[key] as string).trim().slice(0, 300) : "";
    const candidate = {
      name: value("name"),
      sido: value("sido"),
      sigungu: value("sigungu"),
      addressDetail: value("addressDetail"),
      sourceUrl: value("sourceUrl"),
      category: value("category").slice(0, 40) || undefined,
    };
    return candidate.name && /^https?:\/\//.test(candidate.sourceUrl) ? [candidate] : [];
  });
}

export function createClaudePhoneLookup(apiKey: string, model: string): PhoneLookup {
  // 시간 안에 끝나지 않으면 다시 시도하지 않고 실패로 알린다(직원이 기다리는 중이라).
  const client = new Anthropic({ apiKey, maxRetries: 0 });
  const fallback = FALLBACK_MODELS.includes(model);

  return {
    isSample: false,
    async find(digits) {
      const signal = AbortSignal.timeout(TIME_LIMIT_MS);
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt(formatPhone(digits)) }];

      let response: Anthropic.Beta.BetaMessage | undefined;
      for (let turn = 0; turn <= MAX_CONTINUES; turn++) {
        try {
          response = await client.beta.messages.create(
            {
              model,
              max_tokens: 16000,
              // 번호 하나를 찾는 단순한 일이라 생각은 짧게 해 빨리 답하게 한다.
              output_config: { effort: "low" },
              tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: "KR" } }],
              messages,
              ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
            },
            { signal },
          );
        } catch (error) {
          if (error instanceof Anthropic.AuthenticationError) throw new Error("Claude API 키가 맞지 않습니다(ANTHROPIC_API_KEY).");
          if (error instanceof Anthropic.RateLimitError) throw new Error("Claude API 요청이 너무 많습니다.");
          if (error instanceof Anthropic.BadRequestError) throw new Error(`Claude API가 요청을 받지 않았습니다: ${error.message.slice(0, 200)}`);
          if (error instanceof Anthropic.APIError) throw new Error(`Claude API 오류 ${error.status ?? ""}: ${error.message.slice(0, 200)}`);
          throw new Error("Claude API에 연결하지 못했거나 시간이 초과되었습니다.");
        }
        // 웹 검색이 길어지면 중간에 멈춘다. 받은 내용을 그대로 붙여 이어서 받는다.
        if (response.stop_reason !== "pause_turn") break;
        messages.push({ role: "assistant", content: response.content });
      }

      if (!response || response.stop_reason === "pause_turn") throw new Error("웹 검색이 끝나지 않았습니다.");
      if (response.stop_reason === "refusal") throw new Error("AI가 이 번호의 검색을 거절했습니다.");
      if (response.stop_reason === "max_tokens") throw new Error("AI 답이 너무 길어 끝까지 받지 못했습니다.");

      // 웹 검색을 쓰면 답이 출처별로 여러 글 조각으로 나뉘어 온다. 모두 이어 읽는다.
      const text = response.content
        .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
        .map((block) => block.text)
        .join("");
      return readCandidates(text);
    },
  };
}
