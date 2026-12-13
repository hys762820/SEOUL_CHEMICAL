// 실제 구현: Claude API(@anthropic-ai/sdk, 키 ANTHROPIC_API_KEY)로 해외 문서 제목을 한국어로 옮긴다.
// - 제목 여러 개(묶음)를 한 번에 보내고, 응답 형식을 JSON 스키마로 정해(output_config.format) {items:[{i, ko}]} 를 받는다.
// - 받은 개수와 순서(i = 0..n-1)가 보낸 것과 정확히 같아야 한다. 아니면 그 묶음 전체를 실패(format)로 본다.
// - 항목 하나가 원문 제목을 통째로 되풀이하거나, 한글이 없거나, 한자가 남아 있으면 그 항목만 null(품질 실패, 다음 실행에서 다시).
//   (2026-12-02 첫 실행에서 일본 19건이 "原文 (번역)", 영국·오스트리아·스웨덴·베트남 38건이 "번역 (原文 전체)"로 와서 지시를 고치고 이 검사를 더함)
// - 끝난 이유(stop_reason)가 end_turn 이 아니면(max_tokens, refusal 등) 실패로 본다.
// - 오류는 SDK 의 오류 종류로 나눈다(키 오류 / 한도 초과 / 연결 / 그 밖). SDK 가 429·5xx·연결 오류를 2번까지 다시 시도한다.
// - 제목 번역은 단순한 일이라 effort 는 low 로 둔다.

import Anthropic from "@anthropic-ai/sdk";
import { TranslateError, type TitleTranslator } from "./types";

/** 번역 지시(시스템 프롬프트) */
const SYSTEM = `You translate titles of foreign laws, regulations, and official notices into Korean for a Korean chemical trading company.

Rules:
- Translate each title faithfully into natural Korean. Do not add, drop, or explain meaning.
- Write the translation in Korean only. The original title is shown separately, so never repeat the original title, in full or in part, and never put the original title in parentheses.
- Japanese and Chinese titles must also be written in Korean (e.g. "関税定率法" → "관세정률법"), not left in kanji or hanzi.
- Short identifiers may stay as written: law or instrument numbers and years (e.g. "(2008:245)", "No. 2", "2026"), abbreviations (e.g. "PTMEG", "EPA"), CAS numbers, and chemical formulas.
- Never invent proper nouns or official Korean names you are not sure of; for a name you cannot translate with confidence, write it in its original spelling inside the Korean sentence.
- If a title is already in Korean, return it unchanged.
- Return only the translations in the requested JSON shape, one item per input title, in the same order, with the same index "i". No greetings, notes, or commentary.`;

/** 응답 형식: {items:[{i: 입력 순서 번호, ko: 번역}]} */
const SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          i: { type: "integer" },
          ko: { type: "string" },
        },
        required: ["i", "ko"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
} as const;

export function createClaudeTranslator(model: string): TitleTranslator {
  const client = new Anthropic(); // 키는 환경 변수 ANTHROPIC_API_KEY 에서 읽는다(코드·로그에 쓰지 않음)
  return {
    mode: "real",
    model,
    async translateBatch(titles: string[], retryQuality = false): Promise<(string | null)[]> {
      if (titles.length === 0) return [];
      let response: Anthropic.Message;
      try {
        response = await client.messages.create({
          model,
          max_tokens: 16000,
          system: retryQuality
            ? SYSTEM + "\nRetry only the supplied titles. Transliterate names in Hangul. Use no Chinese characters or copied original titles. Preserve identifiers and numbers."
            : SYSTEM,
          output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
          messages: [
            {
              role: "user",
              content: JSON.stringify({ titles: titles.map((title, i) => ({ i, title })) }),
            },
          ],
        });
      } catch (e) {
        if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
          throw new TranslateError("auth", `키 오류(HTTP ${e.status})`);
        }
        if (e instanceof Anthropic.RateLimitError) throw new TranslateError("rate_limit", "한도 초과(HTTP 429)");
        if (e instanceof Anthropic.APIConnectionError) throw new TranslateError("network", "연결 오류");
        if (e instanceof Anthropic.APIError) throw new TranslateError("api", `API 오류(HTTP ${e.status ?? "?"})`);
        throw new TranslateError("api", e instanceof Error ? e.message.slice(0, 120) : "알 수 없는 오류");
      }
      if (response.stop_reason !== "end_turn") {
        throw new TranslateError("format", `응답이 끝까지 오지 않음(stop_reason ${response.stop_reason})`);
      }
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new TranslateError("format", "JSON 이 아님");
      }
      const items = (parsed as { items?: unknown }).items;
      if (!Array.isArray(items) || items.length !== titles.length) {
        throw new TranslateError("format", `개수가 다름(보냄 ${titles.length}, 받음 ${Array.isArray(items) ? items.length : "없음"})`);
      }
      const out = items.map((it, idx) => {
        const row = it as { i?: unknown; ko?: unknown };
        if (row.i !== idx || typeof row.ko !== "string" || !row.ko.trim()) {
          throw new TranslateError("format", `순서·내용이 다름(${idx}번째)`);
        }
        return row.ko.trim();
      });
      // 항목 검사: 원문 제목을 통째로 되풀이했거나(15자 이상인 제목) 한글이 하나도 없으면 그 항목은 쓰지 않는다(null)
      return out.map((ko, idx) => {
        const orig = titles[idx].trim();
        if (orig.length >= 15 && ko.includes(orig)) return null;
        if (!/[가-힣]/.test(ko)) return null;
        if (/[㐀-䶿一-鿿]/.test(ko)) return null; // 한자가 남음(일본어·중국어 제목을 한국어로 다 옮기지 못함)
        return ko;
      });
    },
  };
}
