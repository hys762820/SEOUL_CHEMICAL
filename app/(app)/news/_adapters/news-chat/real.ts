// 이 파일은 뉴스 대화창의 "실제 구현" 역할을 한다.
// Claude API(@anthropic-ai/sdk)에 저장된 기사 목록과 질문을 보내 답을 받는다.
// 목록에 답이 없으면 Claude 가 인터넷 검색(web_search)을 하되, 허용한 사이트(allowedDomains)에서만 찾는다.
// 검색은 기본 방식(web_search_20250305)을 쓴다. 새 방식은 결과를 걸러 쓰는 과정에서 출처 표시가 빠질 수 있어서다.
// 네이버 기사는 넣지 않는다 (목록을 만드는 chat.ts 에서 해외·KOTRA 기사만 넣는다).
// 키는 서버에서만 읽으며 화면(브라우저)으로 보내지 않는다.

import Anthropic from "@anthropic-ai/sdk";
import type {
  ChatAnswer,
  ChatRequest,
  NewsChatAdapter,
  WebSource,
} from "./types";
import { attachUsage, UsageMeter } from "./usage";

const MODEL = "claude-opus-5-5";
const MAX_SEARCHES = 5; // 질문 하나에 인터넷 검색 최대 횟수 (비용·시간 관리)
const MAX_FALLBACK_SOURCES = 5; // 출처 표시가 빠졌을 때 대신 보여 줄 검색 결과 수
const MAX_CONTINUES = 3; // 검색이 길어져 잠깐 멈춘 답(pause_turn)을 이어 받는 최대 횟수

/** "이 사이트는 검색할 수 없다" 오류에서 사이트 이름들을 꺼낸다. 그런 오류가 아니면 빈 목록. */
export function blockedDomainsFrom(error: unknown): string[] {
  const message = error instanceof Error ? error.message : String(error);
  const m = message.match(/domains are not accessible[^[]*\[([^\]]*)\]/);
  return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : [];
}

export function createRealNewsChat(apiKey: string): NewsChatAdapter {
  const client = new Anthropic({ apiKey });
  return {
    mode: "real",
    async ask(request) {
      // 질문 하나 동안 쓴 양을 모두 더한다 (실패해도 그때까지 쓴 양을 오류에 붙여 기록에 남긴다)
      const meter = new UsageMeter(MODEL);
      try {
        try {
          return await askOnce(client, request, meter);
        } catch (e) {
          // 허용 목록의 사이트가 나중에 AI 검색을 막으면 요청 전체가 거절된다. 그 사이트만 빼고 한 번 더 묻는다.
          const blocked = blockedDomainsFrom(e);
          if (blocked.length === 0) throw e;
          console.warn(
            `[news-chat] 검색할 수 없는 사이트를 빼고 다시 묻습니다: ${blocked.join(", ")} (chat.ts 목록에서 빼 주세요)`,
          );
          return await askOnce(
            client,
            { ...request, allowedDomains: request.allowedDomains.filter((d) => !blocked.includes(d)) },
            meter,
          );
        }
      } catch (e) {
        throw attachUsage(e, meter.result());
      }
    },
  };
}

async function askOnce(
  client: Anthropic,
  { instructions, context, history, question, allowedDomains }: ChatRequest,
  meter: UsageMeter,
): Promise<ChatAnswer> {
  const messages: Anthropic.MessageParam[] = [
    ...history.map((t) => ({ role: t.role, content: t.text })),
    { role: "user", content: question },
  ];

  const content: Anthropic.ContentBlock[] = [];
  for (let i = 0; i <= MAX_CONTINUES; i++) {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      system: [
        { type: "text", text: instructions },
        // 기사 목록은 길어서, 같은 대화가 이어지는 동안 다시 읽지 않게 저장(캐시)해 둔다.
        { type: "text", text: context, cache_control: { type: "ephemeral" } },
      ],
      tools: [
        {
          type: "web_search_20250305",
          name: "web_search",
          max_uses: MAX_SEARCHES,
          allowed_domains: allowedDomains,
        },
      ],
      messages,
    });
    meter.add(response.usage);
    content.push(...response.content);
    if (response.stop_reason === "pause_turn") {
      // 서버 쪽 검색이 길어져 잠깐 멈춘 것: 받은 답을 그대로 붙여 다시 보내면 이어서 한다.
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    if (response.stop_reason === "refusal")
      throw new Error("이 질문에는 답할 수 없다는 응답을 받았습니다.");
    break;
  }

  const answer = toAnswer(content);
  answer.webSources = await addKoreanTitles(client, answer.webSources, meter);
  answer.usage = meter.result();
  return answer;
}

/** 중국어 원문 제목인지: 한자가 있고 한글은 없는 제목 */
export function isChineseTitle(title: string): boolean {
  return /[一-鿿]/.test(title) && !/[가-힣]/.test(title);
}

const TITLES_SCHEMA = {
  type: "object",
  properties: { translations: { type: "array", items: { type: "string" } } },
  required: ["translations"],
  additionalProperties: false,
} as const;

/** 중국어 원문 출처에 표시를 하고 제목을 한국어로 옮긴다. 번역에 실패해도 원문 제목은 그대로 보여 준다. */
async function addKoreanTitles(
  client: Anthropic,
  sources: WebSource[],
  meter: UsageMeter,
): Promise<WebSource[]> {
  const marked = sources.map((s) =>
    isChineseTitle(s.title) ? { ...s, chinese: true } : s,
  );
  const chinese = marked.filter((s) => s.chinese);
  if (chinese.length === 0) return marked;
  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: TITLES_SCHEMA },
      },
      system:
        "중국어 기사 제목들을 한국어로 옮긴다. 한국 신문 제목처럼 짧게. 품목은 업계 말로 (尿素 요소, 烧碱 가성소다, 纯碱 소다회, 氯化钙 염화칼슘, 出口 수출, 法检 법정검사). 한자를 섞지 말고 모두 한글로 쓴다. 사이트 이름 부분(예: - 生意社)은 뺀다. 받은 순서대로 같은 개수를 translations 에 담는다.",
      messages: [
        { role: "user", content: JSON.stringify(chinese.map((s) => s.title)) },
      ],
    });
    meter.add(response.usage);
    const text = response.content.find((b) => b.type === "text");
    if (response.stop_reason !== "end_turn" || !text || text.type !== "text")
      return marked;
    const { translations } = JSON.parse(text.text) as {
      translations: string[];
    };
    if (!Array.isArray(translations) || translations.length !== chinese.length)
      return marked;
    const byUrl = new Map(
      chinese.map((s, i) => [s.url, translations[i]?.trim()]),
    );
    return marked.map((s) =>
      byUrl.get(s.url) ? { ...s, titleKo: byUrl.get(s.url) } : s,
    );
  } catch {
    return marked;
  }
}

/** Claude 답에서 본문, 인터넷 출처, 검색 여부를 꺼낸다. */
export function toAnswer(content: Anthropic.ContentBlock[]): ChatAnswer {
  let text = "";
  const web = new Map<string, WebSource>();
  let usedWeb = false;

  const seen = new Map<string, WebSource>(); // 검색 결과로 받은 페이지 (출처 표시가 빠졌을 때 대신 보여 준다)

  for (const block of content) {
    if (block.type === "server_tool_use") usedWeb = true;
    if (
      block.type === "web_search_tool_result" &&
      Array.isArray(block.content)
    ) {
      for (const r of block.content) {
        if (!seen.has(r.url))
          seen.set(r.url, {
            title: r.title || r.url,
            url: r.url,
            cited: false,
          });
      }
    }
    if (block.type !== "text") continue;
    text += block.text;
    for (const c of block.citations ?? []) {
      if (c.type === "web_search_result_location" && !web.has(c.url)) {
        web.set(c.url, { title: c.title ?? c.url, url: c.url });
      }
    }
  }

  // AI 가 검색은 했는데 출처 표시를 빠뜨린 경우: 실제로 받아 본 검색 결과 페이지를 (최대 5개) 대신 보여 준다
  const found =
    web.size > 0
      ? [...web.values()]
      : [...seen.values()].slice(0, MAX_FALLBACK_SOURCES);
  // 같은 기사가 PC판·모바일판처럼 주소만 다르게 두 번 나오면 하나만 남긴다 (제목이 같으면 같은 기사로 본다)
  const titles = new Set<string>();
  const webSources = found.filter((w) => {
    const key = w.title.replace(/\s+/g, "");
    if (titles.has(key)) return false;
    titles.add(key);
    return true;
  });
  return { text: text.trim(), webSources, usedWeb };
}
