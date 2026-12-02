// 공공데이터포털(apis.data.go.kr) API를 부를 때 여러 어댑터가 같이 쓰는 도구.
// 키 값은 요청 주소에만 넣고, 출력·오류·원본 저장에는 가린 주소와 키를 지운 본문만 쓴다.

import { AsyncLocalStorage } from "node:async_hooks";

/** 응답 원본 한 건. 나중에 어떤 항목이 오는지 보려고 남긴다. 키는 들어 있지 않다. */
export type RawResponse = {
  label: string; // 어떤 호출인지 (예: "list p1")
  maskedUrl: string; // 키를 *** 로 가린 요청 주소
  status: number;
  body: string;
};

/** 포털의 "인코딩" 키(%가 들어 있음)를 넣어도 두 번 인코딩되지 않게 풀어 둔다. */
export function normalizeServiceKey(key: string): string {
  return key.includes("%") ? decodeURIComponent(key) : key;
}

type CallOptions = {
  endpoint: string;
  keyParam: "serviceKey" | "ServiceKey" | "OC" | "crkyCn"; // API마다 이름이 다르다 (OC: 국가법령정보 OPEN API, crkyCn: 관세청 UNI-PASS)
  key: string;
  params: Record<string, string>;
  label: string;
  apiName: string; // 오류 메시지 앞에 붙일 이름
};

// ---- 다시 시도 ----
// 일시 오류(연결 실패·시간 초과, HTTP 5xx, 포털 코드 04 HTTP_ERROR·05 SERVICETIMEOUT)면
// 2초 쉬고 최대 2번 더 부른다. 키 오류(코드 30 등)나 요청 오류는 다시 부르지 않는다.

export const RETRY_DELAY_MS = 2000;
export const MAX_RETRIES = 2;
const FETCH_TIMEOUT_MS = 30_000;
const RETRYABLE_PORTAL_CODES = new Set(["04", "05"]);

/** 다시 시도한 기록 한 건. */
export type RetryEvent = {
  apiName: string;
  label: string;
  maskedUrl: string;
  attempt: number; // 몇 번째 다시 시도인지 (1, 2)
  reason: string;
};

const retryStore = new AsyncLocalStorage<RetryEvent[]>();

/**
 * fn 안에서 일어난 다시 시도를 모아서 돌려준다.
 * 요청마다 따로 모이므로(AsyncLocalStorage) 동시에 여러 번 실행돼도 섞이지 않는다.
 */
export async function collectRetries<T>(fn: () => Promise<T>): Promise<{ result: T; retries: RetryEvent[] }> {
  const retries: RetryEvent[] = [];
  const result = await retryStore.run(retries, fn);
  return { result, retries };
}

class RetryableError extends Error {}

/**
 * GET 한 번(일시 오류면 다시 시도 포함). 연결 실패와 게이트웨이 오류(키 오류 등)는 원래 메시지를 담아 오류를 낸다.
 */
export async function callDataGoKr(opts: CallOptions): Promise<RawResponse> {
  const masked = new URLSearchParams({ [opts.keyParam]: "KEY", ...opts.params })
    .toString()
    .replace(`${opts.keyParam}=KEY`, `${opts.keyParam}=***`);
  const maskedUrl = `${opts.endpoint}?${masked}`;

  for (let attempt = 0; ; attempt++) {
    try {
      return await callOnce(opts, maskedUrl);
    } catch (e) {
      if (!(e instanceof RetryableError)) throw e;
      if (attempt >= MAX_RETRIES) {
        throw new Error(`${e.message} (${MAX_RETRIES}번 다시 시도했지만 실패)`);
      }
      retryStore.getStore()?.push({
        apiName: opts.apiName,
        label: opts.label,
        maskedUrl,
        attempt: attempt + 1,
        reason: e.message,
      });
      await sleep(RETRY_DELAY_MS);
    }
  }
}

async function callOnce(opts: CallOptions, maskedUrl: string): Promise<RawResponse> {
  const query = new URLSearchParams({ [opts.keyParam]: opts.key, ...opts.params });

  let res: Response;
  let text: string;
  try {
    res = await fetch(`${opts.endpoint}?${query.toString()}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    text = await res.text();
  } catch (e) {
    // 연결 실패, 시간 초과: 일시 오류로 본다.
    throw new RetryableError(`${opts.apiName} 연결 실패 (${maskedUrl}): ${errorText(e)}`);
  }
  const body = scrubKey(text, opts.key);
  const raw: RawResponse = { label: opts.label, maskedUrl, status: res.status, body };

  const gatewayError = parseGatewayError(body);
  if (gatewayError) {
    const message = `${opts.apiName} 오류 (HTTP ${res.status}, ${maskedUrl}): ${gatewayError}`;
    const reason = gatewayReasonCode(body);
    // 포털 코드 04·05는 일시 오류. 그 밖(30 키 미등록, 20 접근 거부, 22 호출 한도 등)은 바로 실패.
    if (RETRYABLE_PORTAL_CODES.has(reason)) throw new RetryableError(message);
    throw new Error(message);
  }
  if (!res.ok) {
    const message = `${opts.apiName} 오류 (HTTP ${res.status}, ${maskedUrl}): ${bodySummary(body)}`;
    if (res.status >= 500) throw new RetryableError(message);
    throw new Error(message);
  }
  // 정상 HTTP 응답인데 본문 결과 코드가 04·05인 경우도 일시 오류로 본다.
  const resultCode = xmlTag(body, "resultCode") || (body.match(/"resultCode"\s*:\s*"([^"]*)"/)?.[1] ?? "");
  if (RETRYABLE_PORTAL_CODES.has(resultCode)) {
    throw new RetryableError(
      `${opts.apiName} 오류 (${maskedUrl}): 결과 코드 ${resultCode} ${xmlTag(body, "resultMsg")}`,
    );
  }
  return raw;
}

function gatewayReasonCode(body: string): string {
  return (
    xmlTag(body, "returnReasonCode") ||
    (body.match(/"returnReasonCode"\s*:\s*"([^"]*)"/)?.[1] ?? "")
  ).trim();
}

/** 키 오류 등 포털 게이트웨이가 주는 OpenAPI_ServiceResponse(XML 또는 JSON)를 읽는다. 없으면 null. */
export function parseGatewayError(body: string): string | null {
  if (!body.includes("OpenAPI_ServiceResponse")) return null;
  const pick = (name: string) =>
    xmlTag(body, name) || (body.match(new RegExp(`"${name}"\\s*:\\s*"([^"]*)"`))?.[1] ?? "");
  return `${pick("errMsg")} / ${pick("returnAuthMsg")} (코드 ${pick("returnReasonCode")})`;
}

function scrubKey(text: string, key: string): string {
  let out = text;
  for (const k of [key, encodeURIComponent(key)]) {
    if (k) out = out.split(k).join("***");
  }
  return out;
}

/** CAS 번호 형식(숫자2~7-숫자2-숫자1)인지 확인한다. 아니면 오류를 낸다. */
export function assertCas(cas: string): void {
  if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) {
    throw new Error(`CAS 번호 형식이 아닙니다: "${cas}"`);
  }
}

// ---- XML 읽기 (패키지 없이, 이 API들의 단순한 구조만 다룬다) ----

/** 첫 번째 <name>…</name> 안의 글자. 없으면 빈 글자. */
export function xmlTag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decodeXml(m[1]).trim() : "";
}

/** 모든 <item>…</item> 의 안쪽 글자. */
export function xmlItems(xml: string): string[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
}

export function decodeXml(s: string): string {
  const cdata = s.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  if (cdata) return cdata[1];
  return s
    .replace(/&#xd;/gi, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

export function bodySummary(text: string): string {
  const plain = text
    .replace(/<\?xml[^>]*\?>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.slice(0, 300) || "(응답 본문 없음)";
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
