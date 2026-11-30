// 실제 구현. OpenAI Responses API 의 웹 검색으로 전화번호의 아파트·기관을 찾는다.
// 외부로 보내는 것은 전화번호뿐이다. AI 답은 틀릴 수 있으므로 직원이 출처를 보고 고른다.
// 문서: https://developers.openai.com/api/docs/guides/tools-web-search

import { formatPhone } from "../../_lib/format";
import type { PhoneCandidate, PhoneLookup } from "./types";

type ResponseBody = {
  output?: { type: string; content?: { type: string; text?: string }[] }[];
};

function prompt(phone: string): string {
  return [
    `대한민국 전화번호 또는 팩스번호 ${phone} 를 웹에서 검색해, 이 번호를 쓰는 아파트 단지(관리사무소)나 기관을 찾아 주세요.`,
    "검색한 페이지에 이 번호가 실제로 적혀 있는 곳만 알려 주세요. 추측하지 마세요. 없으면 빈 목록입니다.",
    '설명 없이 JSON 만 답하세요: {"candidates":[{"name":"","sido":"","sigungu":"","addressDetail":"","sourceUrl":""}]}',
    "sourceUrl 에는 번호를 확인한 페이지 주소를 적습니다. 후보는 최대 5개입니다.",
  ].join("\n");
}

/** AI 답에서 JSON 부분만 읽는다. 이름이나 출처가 없는 후보는 버린다. */
export function readCandidates(text: string): PhoneCandidate[] {
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const list: unknown = (JSON.parse(json) as { candidates?: unknown }).candidates;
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
    };
    return candidate.name && /^https?:\/\//.test(candidate.sourceUrl) ? [candidate] : [];
  });
}

export function createOpenAiPhoneLookup(apiKey: string, model: string): PhoneLookup {
  return {
    isSample: false,
    async find(digits) {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          tools: [{ type: "web_search", user_location: { type: "approximate", country: "KR" } }],
          tool_choice: "required",
          input: prompt(formatPhone(digits)),
        }),
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`OpenAI 응답 ${response.status}`);

      const body = (await response.json()) as ResponseBody;
      const text = (body.output ?? [])
        .filter((item) => item.type === "message")
        .flatMap((item) => item.content ?? [])
        .filter((part) => part.type === "output_text")
        .map((part) => part.text ?? "")
        .join("");
      return readCandidates(text);
    },
  };
}
