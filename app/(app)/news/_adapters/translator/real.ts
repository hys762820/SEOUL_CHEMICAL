// 이 파일은 제목 번역의 "실제 구현" 역할을 한다.
// Claude API(Anthropic 공식 패키지 @anthropic-ai/sdk)로 영어·중국어 기사 제목을 한국어로 바꾼다.
// 제목 하나당 요청 하나를 보내고(동시에 8개까지), 정해 둔 JSON 모양({ "translation": "..." })으로만 답을 받는다.
// 여러 제목을 한 번에 보내면 답이 중간에 끊겨 순서가 어긋나는 일이 있어 하나씩 보낸다.
// 해외(NewsData.io) 기사 제목(영어, 중국 원문 뉴스는 중국어)만 넣는다. 네이버 기사는 절대 넣지 않는다.
// 키는 서버에서만 읽으며 화면(브라우저)으로 보내지 않는다.

import Anthropic from "@anthropic-ai/sdk";
import type { TitleTranslator } from "./types";

// 더 싼 Haiku 5.5 와 비교해 봤더니(2026-12-01, 제목 16개) 인도 단위(crore)를 1,000배·10배 틀리게 옮기는 일이 있어
// Opus 5.5 를 그대로 쓴다. 제목 하나에 약 0.4센트(5원 안팎)라 비용 부담은 작다.
const MODEL = "claude-opus-5-5";
const CONCURRENCY = 8; // 동시에 보내는 요청 수

export const SYSTEM_PROMPT = `너는 화학 원료 수입 회사 직원들이 읽을 해외 뉴스 제목 하나(영어 또는 중국어)를 한국어로 옮긴다.
- 한국 신문 제목처럼 짧고 자연스럽게 쓴다. 뜻을 더하거나 빼지 않는다.
- 보도자료·배포사 머리말은 옮기지 않고 기사 내용만 옮긴다. 예: "MarketOne Media Group: Barchart Featured Article: US Road Salt Shortage…" → "미국 제설용 소금 부족…", "PRESS RELEASE: …", "Press Release - …", "(Sponsored)" 같은 앞뒤 머리말은 뺀다.
- 품목 이름은 업계에서 쓰는 한국어로 쓴다: urea 요소, caustic soda·sodium hydroxide 가성소다, soda ash·sodium carbonate 소다회, calcium chloride 염화칼슘, magnesium chloride 염화마그네슘, phosphoric acid 인산, sodium bicarbonate 중탄산나트륨, glycerin 글리세린, ammonium chloride 염화암모늄, diammonium phosphate 인산이암모늄(DAP).
- 중국어 제목의 품목 이름도 업계 말로 쓴다: 尿素 요소, 烧碱·液碱 가성소다, 纯碱 소다회, 氯化钙 염화칼슘, 磷酸 인산, 磷酸二铵 인산이암모늄(DAP), 化肥 비료, 钾肥 칼리 비료, 复合肥 복합비료, 出口 수출, 法检 법정검사, 磷石膏制酸·制硫酸 인산석고로 황산 제조("제산"이라고 쓰지 않는다. 제산은 위산을 줄이는 약을 뜻한다). 제목은 한글로 쓰고 한자를 섞지 않는다. 다만 중국 회사 이름은 한글 발음 뒤 괄호에 원래 한자를 한 번 둔다(예: 화루헝성(华鲁恒升)). 위안·만 톤 같은 단위는 우리 숫자로 바꾼다(14.45亿元 → 14억4,500만 위안, 200万吨 → 200만 톤).
- 숫자, 단위, 회사·기관 이름은 원문 그대로 살린다. 다만 인도식 단위는 우리 숫자로 바꾼다: crore·cr 는 1천만(4 crore tonnes → 4천만 톤, Tk 730cr → 73억 타카), lakh 는 10만(12.7 LMT → 127만 톤), Rs 는 루피, Tk 는 타카. "크로르", "라크"처럼 단위를 소리 나는 대로 쓰지 않는다.
- 금액·물량은 14억5,000만 달러, 1,000만 톤처럼 억과 그 뒤 숫자를 붙여 쓰고 천 단위는 쉼표 숫자로 쓴다("14억 5천만"이라고 쓰지 않는다).
- 지명·용어는 띄어쓰기를 맞춘다: 수에즈 운하, 파나마 운하, 호르무즈 해협, 홍해. potash 는 칼리, ammonia 는 암모니아, fertiliser·fertilizer 는 비료.
- 자주 나오는 비료·화학 회사는 늘 같은 한글로 쓴다: Nutrien 뉴트리엔, Mosaic 모자이크, CF Industries CF인더스트리즈, Yara 야라, Tata Chemicals 타타케미칼, Genesis Alkali 제네시스 알칼리. 그 밖의 회사·기관 이름은 영어 그대로 둔다.
- translation 에 한국어 제목 하나만 담는다.`;

/** 답의 모양: 한국어 제목 하나 */
const OUTPUT_SCHEMA = {
  type: "object",
  properties: { translation: { type: "string" } },
  required: ["translation"],
  additionalProperties: false,
} as const;

/** 제목 하나를 번역한다. 실패하면 null. */
async function translateOne(client: Anthropic, title: string): Promise<string | null> {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    // 안전 검사로 거절되면 서버가 다른 모델로 한 번 더 시도한다.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    // 제목 번역은 단순한 일이라 생각을 적게 하도록 한다. (비용·시간 절약)
    output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: title }],
  });

  if (response.stop_reason !== "end_turn") return null; // 거절되거나 중간에 끊긴 답은 쓰지 않는다
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return null;
  const parsed = JSON.parse(text.text) as { translation?: unknown };
  return typeof parsed.translation === "string" && parsed.translation.trim() ? parsed.translation.trim() : null;
}

export function createRealTranslator(apiKey: string): TitleTranslator {
  const client = new Anthropic({ apiKey });
  return {
    mode: "real",
    async translate(titles) {
      const result: (string | null)[] = new Array(titles.length).fill(null);
      const errors: string[] = [];
      let next = 0;

      // 일꾼 5개가 남은 제목을 하나씩 가져가 번역한다.
      async function worker() {
        while (next < titles.length) {
          const i = next++;
          try {
            result[i] = await translateOne(client, titles[i]);
          } catch (e) {
            errors.push(e instanceof Error ? e.message : String(e));
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, titles.length) }, worker));

      // 전부 실패했으면 원인을 알 수 있게 오류로 알린다. (일부만 실패하면 다음 실행 때 다시 번역한다)
      if (titles.length > 0 && result.every((t) => t === null)) {
        throw new Error(`제목 번역 전부 실패${errors[0] ? `: ${errors[0]}` : ""}`);
      }
      return result;
    },
  };
}
