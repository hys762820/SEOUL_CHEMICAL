// 이 파일은 "AI 기사 판단"의 실제 구현 역할을 한다.
// Claude API(Anthropic 공식 패키지 @anthropic-ai/sdk)로 기사 제목을 판단한다.
//   - judge: 제목 하나당 요청 하나(동시에 8개까지). 업무 관련 여부·이유와, 필요하면 한국어 번역 제목을 함께 받는다.
//     번역 규칙은 translator/real.ts 의 SYSTEM_PROMPT 를 그대로 쓴다 (번역 결과가 예전과 같게).
//   - rankHome: 홈 후보 기사마다 1~5 등급을 받아, 높은 등급 먼저·같은 등급은 규칙 순서로 줄 세운다.
//   - findSameStory: 새 기사 목록과 기존 기사 목록을 한 번에 보내 같은 사건을 다룬 쌍을 받는다.
// 긴 안내문(번역 규칙·판단 기준)은 캐시해 두어, 같은 수집에서 두 번째 요청부터는 안내문 값이 거의 들지 않는다.
// 네이버 기사는 절대 넣지 않는다. 키는 서버에서만 읽는다.

import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT as TRANSLATE_RULES } from "../translator/real";
import { UsageMeter } from "../news-chat/usage";
import { rankByGrade, validPairs } from "./pairs";
import type { ArticleAi, JudgeInput, JudgeOutput, RankInput, StoryItem } from "./types";

// 2026-12-06 팀 결정: Opus 5.5 → Haiku 5.5 (비용 약 40분의 1). 실제 기사로 Opus 결과와 비교한 뒤 바꿨다 (news.md "AI 기사 판단")
export const MODEL = "claude-haiku-5-5";
/**
 * 기사 판단이 실패한 제목만 한 번 더 보내는 모델 (2026-12-09).
 * Haiku 가 답을 못 한 제목(거절·빈 번역 등)은 다음 수집 때도 똑같이 실패해서, 번역 없이·"관련 적음" 표시 없이 계속 남았다
 * (예: 중국 원문 "尿素霜真能保湿？…" 요소 크림 피부 기사). 이런 제목은 드물어서 비싼 모델로 다시 보내도 비용은 작다.
 */
export const RETRY_MODEL = "claude-opus-5-5";
const CONCURRENCY = 8;
/** 같은 기사 찾기 한 번에 넣는 새 기사 수 (너무 많으면 답이 길어져 끊길 수 있다) */
const STORY_BATCH = 60;

/** 업무 관련 판단 기준. 회사 품목 목록은 부를 때 붙인다 */
export const JUDGE_RULES = `[판단] 기사 제목과 칸 이름을 보고, 이 회사 직원이 업무로 읽을 만한 기사인지 판단한다.
회사는 한국의 화학 원료 수입·유통 회사다. 직원은 품목 시세, 수급, 수입 규제, 물류를 살피려고 이 뉴스를 본다.
업무로 읽을 만한 기사 (relevant = true):
- 회사 품목이나 그 원료·대체재(암모니아, 칼리, 인광석, 석탄, 천연가스, 소금 등)의 가격, 수급, 생산, 수요, 재고, 공장 가동·정비·사고로 인한 공급 차질
- 수출입 규제와 통상: 관세, 반덤핑, 수출 통제·쿼터, 법정검사, FTA·원산지, 통관 제도, 무역 협상
- 국제 물류: 해상 운임, 항만 적체, 운하·해협 통행, 항만·운송 파업, 선박 수급
- 주요 생산국(중국, 인도, 중동, 미국, 러시아 등)의 화학·비료 산업 정책과 시장, 화학·비료 회사의 생산·증설·인수·실적
- 환율, 원자재 시장 전반처럼 수입 원가에 영향을 주는 경제 소식
업무와 거리가 먼 기사 (relevant = false):
- 주가 등락, 종목 추천, 목표 주가, 펀드·투자 홍보, 증권사 장 전망
- 대학·연구소의 연구 성과, 실험실 신기술 홍보 (상용 생산·공급 이야기가 아닌 것)
- 공급과 상관없는 지역 사건·사고(동네 가스 누출, 교통사고, 범죄), 업무와 상관없는 소송
- 인물·인사·부고·행사·시상·채용·교육·역량 강화 프로그램, 기관 예산·성과 홍보
- 품목 이름이 다른 뜻으로 쓰인 기사(건강, 의약, 요리, 생활 요령, 농사 요령, 수영장 관리 등), 퀴즈, 칼럼, 생활 정보
- 회사 품목과 상관없는 다른 산업(반도체, 자동차, 타이어, 배터리 소재, 갈륨 같은 반도체 광물, 화장품, 부동산·건설 개발 등)만 다루는 기사. 관세·수출 통제라는 말이 있어도 그 산업 이야기뿐이면 관련 없다
  (예: "EU, 중국산 타이어에 추가 관세", "트럼프 관세 압박에 삼성·SK 반도체 고심", "관세 협상 중 베트남, 하노이에 트럼프 타워 추진", "중국, 미국행 갈륨 선적 승인").
  다만 한 나라의 수입품 전체에 걸리는 관세(예: 미국의 한국산 25% 관세), 화학·비료 원료에 걸린 조치, 해상 운임·항만·운하처럼 모든 수입에 영향을 주는 소식은 관련 있다
- 실제 조치가 아닌 논평·학술 논문·여론조사, 정치인의 원론적 발언만 있는 무역 기사 (예: "학술 논문, 트럼프 관세 전략을 최적의 정책으로 입증")
- 시장조사 업체의 보고서 홍보 글 ("○○ 시장 2032년까지 연 ○% 성장 전망" 같은 광고성 보도자료)
- 운하·항만 기사라도 통행·운임·적체와 상관없는 시설 계약·투자 홍보 (예: "수에즈 운하 선박 폐기물 처리 시설 계약")
- 한 지역의 단속·압수·인허가 절차 소식 (예: "인도 ○○ 당국, 보조금 요소 10톤 압수", "○○ 카운티, 암모니아 공장 지하수 규정 검토"). 나라 전체의 정책·수입 규제는 관련 있다
- 한 도시·마을의 제설 작업·재난 대응 현장 소식 (예: "○○현 제설제 80톤 확보, 복구팀 출동"). 제설제 가격·수급·수출 소식은 관련 있다
판단이 애매하면 relevant = true 로 둔다. 필요한 기사를 빼는 실수가 쓸모없는 기사를 남기는 실수보다 훨씬 나쁘다.
reason 에는 판단 이유를 한국어 한 문장(30자 안팎)으로 쓴다.
[번역] 요청에 "번역: 필요"라고 적혀 있으면 위 번역 규칙대로 제목을 한국어로 옮겨 translation 에 담는다. "번역: 필요 없음"이면 translation 은 빈 문자열로 둔다.`;

const JUDGE_SCHEMA = {
  type: "object",
  properties: {
    relevant: { type: "boolean" },
    reason: { type: "string" },
    translation: { type: "string" },
  },
  required: ["relevant", "reason", "translation"],
  additionalProperties: false,
} as const;

export const STORY_RULES = `너는 화학 원료 수입 회사의 뉴스 화면에서 같은 사건을 다룬 기사를 하나로 묶는 일을 한다.
"새 기사" 각각에 대해, "기존 기사" 또는 번호가 더 작은 "새 기사" 가운데 같은 사건·같은 발표·같은 발언을 다룬 기사가 있으면 그 번호를 same_as 에 적는다.
- 언론사가 다르고 말이 달라도(영어·한국어·중국어가 섞여도) 같은 사건이면 같은 기사다. 금액이나 숫자를 다르게 적어도(예: $780M 과 780 mln) 같은 사건이면 같다.
- 같은 품목·같은 주제라도 다른 사건이면 같은 기사가 아니다: 다른 날의 시세, 다른 나라의 조치, 같은 회사의 다른 발표, 후속 보도(새 사실이 더해진 것)는 따로 둔다.
- 확실할 때만 적는다. 같은 기사가 없는 새 기사는 목록에 넣지 않는다.
- same_as 는 반드시 그 기사보다 번호가 작은 기사여야 한다.`;

const STORY_SCHEMA = {
  type: "object",
  properties: {
    pairs: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "integer" }, same_as: { type: "integer" } },
        required: ["id", "same_as"],
        additionalProperties: false,
      },
    },
  },
  required: ["pairs"],
  additionalProperties: false,
} as const;

/**
 * 홈 "알아둘 소식" 순위 기준 (2026-12-07 사용자 결정: 규칙으로 고른 후보를 AI 가 회사 입장에서 다시 줄 세운다).
 * 회사 담당자가 거듭 강조한 "반덤핑·수출입 제재 같은 부정적인 소식"을 가장 먼저 본다.
 */
export const RANK_RULES = `너는 한국의 화학 원료 수입·유통 회사 직원이 아침에 홈 화면에서 가장 먼저 볼 뉴스를 고르는 일을 한다.
회사는 중국·베트남·인도·미국 등에서 화학 원료와 비료 원료를 수입해 국내에 판다. 회사 담당자는 반덤핑, 수출·수입 제재 같은 부정적인 소식을 홈에서 가장 먼저 보고 싶어 한다.
후보 기사마다 "이 회사의 수입·판매에 주는 영향"을 아래 등급표로 매긴다. 순서는 정하지 않는다(같은 등급 안의 순서는 프로그램이 정한다).
5: 회사 품목이나 그 원료에 직접 걸린 무역 제재·규제(반덤핑, 상계관세, 수출 금지·통제, 수입 규제, 관세 인상) 또는 공급 차질(주요 생산국의 설비 중단, 수출 중단, 공급 부족, 감산)
4: 회사가 수입하는 나라(중국, 베트남, 인도, 미국)나 한국의 수입에 걸린 화학·비료 제재·규제, 화학·비료 산업 전반의 큰 제재·공급 차질
3: 회사 품목의 가격·수급 변화(가격 급등락, 판매량 급변), 한국 무역 전반에 걸린 관세·반덤핑·쿼터 압박
2: 정부의 대응·회의·지원책, 공장 증설·투자 계획, 관세 인하·면제 같은 좋은 소식, 국내 화학물질 제도 안내
1: 한 지역(도시·마을)에만 영향이 있는 소식, 규모가 작은 나라의 제안 단계 소식, 실제 조치가 아닌 비판·여론·전망 기사, 행사 소식, 회사 품목·화학과 거리가 먼 산업 소식
- 회의·TF·간담회 개최 소식은 다루는 주제가 커도 2를 넘지 않는다.
- 같은 사건을 다룬 기사가 여럿이면 가장 구체적인 하나만 원래 등급, 나머지는 1.
후보 기사마다 한 번씩 grades 에 담는다. reason 에는 그 등급을 준 이유를 한국어 한 문장(30자 안팎)으로 쓴다.`;

const RANK_SCHEMA = {
  type: "object",
  properties: {
    grades: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "integer" }, grade: { type: "integer" }, reason: { type: "string" } },
        required: ["id", "grade", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["grades"],
  additionalProperties: false,
} as const;

/** 응답에서 JSON 답을 꺼낸다. 끝까지 답하지 못했으면 null */
function readJson<T>(response: Anthropic.Beta.BetaMessage): T | null {
  if (response.stop_reason !== "end_turn") return null; // 거절되거나 중간에 끊긴 답은 쓰지 않는다
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return null;
  return JSON.parse(text.text) as T;
}

/**
 * 안전 검사로 거절되면 서버가 다른 모델로 한 번 더 시도하게 하는 설정.
 * Haiku 5.5 는 이 기능(서버 쪽 대체 모델)이 없어서 Opus 같은 모델일 때만 붙인다.
 */
function fallbackOptions(model: string) {
  return model.startsWith("claude-haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const };
}

/** 생각 정도(effort). Haiku 는 "low"에서 숫자 단위 번역이 틀려(2026-12-06 비교) 판단·같은 기사 찾기 모두 "medium" */
function effortFor(model: string): "low" | "medium" {
  return model.startsWith("claude-haiku") ? "medium" : "low";
}

/** model 은 비교 시험용으로만 바꾼다 (평소에는 MODEL) */
export function createRealArticleAi(apiKey: string, model: string = MODEL): ArticleAi {
  const client = new Anthropic({ apiKey });

  return {
    mode: "real",

    async judge(items: JudgeInput[], products: string[]) {
      const meter = new UsageMeter(model);
      // 다시 보낸 요청은 그 모델 값으로 따로 센다 (비용 어림이 낮게 나오지 않게)
      const retryMeter = new UsageMeter(RETRY_MODEL);
      const results: (JudgeOutput | null)[] = new Array(items.length).fill(null);
      const errors: string[] = [];
      // 안내문: 번역 규칙 + 판단 기준 + 회사 품목. 한 수집 안에서 늘 같으므로 캐시한다
      const system = `${TRANSLATE_RULES}\n\n${JUDGE_RULES}\n회사 품목: ${products.join(", ")}`;

      // 먼저 기본 모델로, 답을 못 받으면(거절·끊김·빈 번역) 그 제목만 RETRY_MODEL 로 한 번 더
      async function judgeOne(item: JudgeInput): Promise<JudgeOutput | null> {
        if (model === RETRY_MODEL) return judgeWith(model, meter, item);
        let first: JudgeOutput | null = null;
        try {
          first = await judgeWith(model, meter, item);
        } catch (e) {
          // 답 모양이 깨진 경우(JSON 읽기 실패) 등도 다시 보낸다. 다시 보낸 것도 실패하면 그 오류가 밖으로 나간다
          errors.push(e instanceof Error ? e.message : String(e));
        }
        return first ?? judgeWith(RETRY_MODEL, retryMeter, item);
      }

      async function judgeWith(model: string, meter: UsageMeter, item: JudgeInput): Promise<JudgeOutput | null> {
        const response = await client.beta.messages.create({
          model,
          max_tokens: 4000,
          // 안전 검사로 거절되면 서버가 다른 모델로 한 번 더 시도한다 (지원하는 모델만)
          ...fallbackOptions(model),
          // 제목 하나 판단은 단순한 일이라 생각을 적게 한다 (비용·시간 절약).
          // 단 Haiku 는 "low"면 "Rs 16,649 crore"를 "1조 6,649억 루피"로 잘못 옮기고(10배) 판단도 Opus 와 덜 맞아서 "medium" (2026-12-06 비교)
          output_config: { effort: effortFor(model), format: { type: "json_schema", schema: JUDGE_SCHEMA } },
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: `칸: ${item.kind}\n번역: ${item.translate ? "필요" : "필요 없음"}\n제목: ${item.title}` }],
        });
        meter.add(response.usage);
        const parsed = readJson<{ relevant?: unknown; reason?: unknown; translation?: unknown }>(response);
        if (!parsed || typeof parsed.relevant !== "boolean") return null;
        const titleKo = typeof parsed.translation === "string" ? parsed.translation.trim() : "";
        // 번역이 필요했는데 비어 있으면 실패로 본다 (다음 수집 때 다시)
        if (item.translate && !titleKo) return null;
        return {
          relevant: parsed.relevant,
          reason: typeof parsed.reason === "string" ? parsed.reason.trim().slice(0, 120) : "",
          titleKo: item.translate ? titleKo : undefined,
        };
      }

      // 첫 건은 혼자 보내 안내문을 캐시에 올린다. 처음부터 8개를 동시에 보내면 8개 모두 캐시 저장값(비싼 쪽)을 낸다
      let next = 0;
      if (items.length > 1) {
        next = 1;
        try {
          results[0] = await judgeOne(items[0]);
        } catch (e) {
          errors.push(e instanceof Error ? e.message : String(e));
        }
      }
      async function worker() {
        while (next < items.length) {
          const i = next++;
          try {
            results[i] = await judgeOne(items[i]);
          } catch (e) {
            errors.push(e instanceof Error ? e.message : String(e));
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));

      // 전부 실패했으면 원인을 알 수 있게 오류로 알린다. (일부만 실패하면 다음 실행 때 다시 한다)
      if (items.length > 0 && results.every((r) => r === null)) {
        throw new Error(`AI 판단 전부 실패${errors[0] ? `: ${errors[0]}` : ""}`);
      }
      return { results, usd: meter.result().costUsd + retryMeter.result().costUsd };
    },

    async findSameStory(fresh: StoryItem[], known: StoryItem[]) {
      const meter = new UsageMeter(model);
      const pairs: { id: number; same_as: number }[] = [];
      const line = (s: StoryItem) => `${s.id}. ${s.title.replace(/\s+/g, " ").trim()}`;

      for (let i = 0; i < fresh.length; i += STORY_BATCH) {
        const batch = fresh.slice(i, i + STORY_BATCH);
        // 앞 묶음의 새 기사도 다음 묶음에서는 "기존 기사"로 본다
        const before = [...known, ...fresh.slice(0, i)];
        const response = await client.beta.messages.create({
          model,
          max_tokens: 8000,
          ...fallbackOptions(model),
          output_config: { effort: effortFor(model), format: { type: "json_schema", schema: STORY_SCHEMA } },
          system: STORY_RULES,
          messages: [
            {
              role: "user",
              content: `기존 기사:\n${before.map(line).join("\n") || "(없음)"}\n\n새 기사:\n${batch.map(line).join("\n")}`,
            },
          ],
        });
        meter.add(response.usage);
        const parsed = readJson<{ pairs?: { id: number; same_as: number }[] }>(response);
        if (!parsed) throw new Error("같은 기사 찾기 답이 끊겼습니다");
        pairs.push(...(parsed.pairs ?? []));
      }
      return { pairs: validPairs(pairs, fresh, known), usd: meter.result().costUsd };
    },

    async rankHome(items: RankInput[], products: string[]) {
      if (items.length === 0) return { ranking: [], usd: 0 };
      const meter = new UsageMeter(model);
      const response = await client.beta.messages.create({
        model,
        max_tokens: 8000,
        ...fallbackOptions(model),
        output_config: { effort: effortFor(model), format: { type: "json_schema", schema: RANK_SCHEMA } },
        system: `${RANK_RULES}\n회사 품목: ${products.join(", ")}`,
        messages: [{ role: "user", content: `후보 기사:\n${items.map((i) => `${i.id}. ${i.title} [${i.meta}]`).join("\n")}` }],
      });
      meter.add(response.usage);
      const parsed = readJson<{ grades?: { id: number; grade?: unknown; reason?: unknown }[] }>(response);
      if (!parsed) throw new Error("홈 순위 답이 끊겼습니다");
      // 등급이 높은 기사 먼저, 같은 등급은 받은 순서(규칙 순서) 그대로 (2026-12-07: 순서를 통째로 맡기니 매번 크게 흔들렸다)
      return { ranking: rankByGrade(parsed.grades ?? [], items), usd: meter.result().costUsd };
    },
  };
}
