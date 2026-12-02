// 실제 구현: 공공데이터포털 "관세청_세관장확인대상 물품" API.
// 키 값은 요청 주소에만 넣고, 출력하거나 오류 메시지에 담을 때는 가린다.

import { callDataGoKr, normalizeServiceKey } from "../data-go-kr/common";
import { assertHsCode } from "./types";
import type { CustomsRequirement, CustomsRequirementsAdapter } from "./types";

const ENDPOINT =
  "https://apis.data.go.kr/1220000/retrieveCcctLworCd/getRetrieveCcctLworCd";
const IMPORT = "2"; // imexTpcd: 1 수출, 2 수입
const OK_CODES = new Set(["00", "000", "0"]);

export function createRealAdapter(serviceKey: string): CustomsRequirementsAdapter {
  // 포털의 "인코딩" 키(%가 들어 있음)를 넣어도 두 번 인코딩되지 않게 풀어 둔다.
  const key = normalizeServiceKey(serviceKey);

  return {
    source: "real",
    async getRequirements(hsCode: string): Promise<CustomsRequirement[]> {
      assertHsCode(hsCode);
      const masked = maskedRequestUrl(hsCode);

      // 공통 도구로 부른다: 키 가리기, 키 오류(OpenAPI_ServiceResponse) 처리, 일시 오류 다시 시도.
      const res = await callDataGoKr({
        endpoint: ENDPOINT,
        keyParam: "serviceKey",
        key,
        params: { hsSgn: hsCode, imexTpcd: IMPORT },
        label: `getRetrieveCcctLworCd ${hsCode}`,
        apiName: "세관장확인 API",
      });
      const xml = res.body;

      const resultCode = tag(xml, "resultCode");
      const resultMsg = tag(xml, "resultMsg");
      if (!OK_CODES.has(resultCode)) {
        const detail = resultCode
          ? `결과 코드 ${resultCode} ${resultMsg}`
          : bodySummary(xml);
        throw new Error(`세관장확인 API 오류 (${masked}): ${detail}`);
      }

      return items(xml).map((item) => ({
        hsCode: tag(item, "hsSgn"),
        lawCode: tag(item, "dcerCfrmLworCd"),
        lawName: tag(item, "dcerCfrmLworNm"),
        agencyCode: tag(item, "reqApreIttCd"),
        agencyName: tag(item, "reqApreIttNm"),
        documentName: tag(item, "reqCfrmIstmNm"),
        startDate: tag(item, "aplyStrtDt"),
      }));
    },
  };
}

/** 키를 가린 요청 주소. 로그와 오류 메시지에는 이것만 쓴다. */
export function maskedRequestUrl(hsCode: string): string {
  return buildUrl("KEY", hsCode).replace("serviceKey=KEY", "serviceKey=***");
}

function buildUrl(key: string, hsCode: string): string {
  const params = new URLSearchParams({ serviceKey: key, hsSgn: hsCode, imexTpcd: IMPORT });
  return `${ENDPOINT}?${params.toString()}`;
}

function items(xml: string): string[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
}

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decodeXml(m[1]).trim() : "";
}

function decodeXml(s: string): string {
  const cdata = s.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  if (cdata) return cdata[1];
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/** 알 수 없는 형식의 응답 본문을 태그를 빼고 한 줄로 줄인다. */
function bodySummary(text: string): string {
  const plain = text
    .replace(/<\?xml[^>]*\?>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.slice(0, 300) || "(응답 본문 없음)";
}
