/** 연결이 끊겼을 때 다시 해 보기 전에 쉬는 시간 */
const RETRY_WAIT_MS = 1_000;
/** 처음 한 번에 더해 다시 해 보는 횟수 */
const RETRIES = 2;

/**
 * 여기서 다시 보낼 요청인지. 고치기(PATCH), 지우기(DELETE), 바꾸기(PUT)와 upsert(같은 키면 덮어쓰기)는 다시 보내도 결과가 같다.
 * - 읽기(GET, HEAD, OPTIONS)는 postgrest-js 가 이미 세 번까지 다시 보내므로 여기서는 건드리지 않는다. 겹치면 너무 오래 기다린다.
 * - 그냥 넣기(insert)와 rpc 는 첫 요청이 이미 반영됐는데 응답만 못 받았을 수 있어 다시 보내지 않는다.
 */
export function shouldRetryWrite(init?: RequestInit): boolean {
  const method = (init?.method ?? "GET").toUpperCase();
  if (method === "PATCH" || method === "DELETE" || method === "PUT") return true;
  if (method !== "POST") return false;
  const prefer = new Headers(init?.headers).get("Prefer") ?? "";
  return prefer.includes("resolution=");
}

/**
 * Supabase 에 보내는 쓰기 요청이 연결 단계에서 실패하면(Vercel 과 Supabase 사이가 잠깐 끊기면 'TypeError: fetch failed') 잠깐 쉬고 다시 보낸다.
 * Supabase 가 답한 오류(4xx, 5xx)는 다시 보내지 않는다.
 */
export function createRetryingFetch(base: typeof fetch = fetch, waitMs = RETRY_WAIT_MS): typeof fetch {
  return async (input, init) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await base(input, init);
      } catch (error) {
        const network = error instanceof TypeError;
        if (!network || attempt >= RETRIES || init?.signal?.aborted || !shouldRetryWrite(init)) throw error;
        await new Promise((resolve) => setTimeout(resolve, waitMs * (attempt + 1)));
      }
    }
  };
}
