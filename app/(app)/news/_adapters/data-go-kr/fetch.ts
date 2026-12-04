// 이 파일은 공공데이터포털(apis.data.go.kr) 요청 보내기 역할을 한다.
// KOTRA 단신속보뉴스와 KOTRA 해외시장뉴스가 함께 쓴다.
// 공공데이터포털은 가끔 일시적으로 오류("HTTP 에러")를 내므로, 실패하면 잠깐 기다렸다가 최대 4번까지 시도한다
// (2026-12-04: 3번 모두 실패한 적이 있어 한 번 늘림. 같은 요청을 연달아 보내면 되기도 하고 안 되기도 한다).
// 오류 문구에는 인증키가 섞이지 않게 주소를 넣지 않는다.

const TRIES = 4;

/** 공공데이터포털 인증키를 주소에 붙일 모양으로 바꾼다. 인코딩 키(% 포함)는 그대로, 디코딩 키는 변환해서 붙인다. */
export function encodeServiceKey(serviceKey: string): string {
  return serviceKey.includes("%") ? serviceKey : encodeURIComponent(serviceKey);
}

type GatewayError = { OpenAPI_ServiceResponse?: { cmmMsgHeader?: { returnAuthMsg?: string; errMsg?: string } } };

/** JSON 응답을 받아 돌려준다. label 은 오류 문구에 쓸 이름 (예: "KOTRA 해외시장뉴스 1쪽") */
export async function fetchDataGoKrJson<T extends { response?: unknown }>(url: string, label: string): Promise<T> {
  let lastError = "";

  for (let attempt = 1; attempt <= TRIES; attempt++) {
    try {
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      const text = await res.text();
      try {
        const json = JSON.parse(text) as T & GatewayError;
        if (json.response) return json;
        const header = json.OpenAPI_ServiceResponse?.cmmMsgHeader;
        lastError = header?.returnAuthMsg ?? header?.errMsg ?? `응답 ${res.status}`;
        // 인증키 문제나 없는 서비스는 다시 해도 같으므로 바로 멈춘다.
        if (/KEY|SERVICE_ERROR|등록되지|없거나/.test(`${header?.errMsg ?? ""}${header?.returnAuthMsg ?? ""}`)) break;
      } catch {
        lastError = /SERVICE_KEY/.test(text) ? "인증키 오류 (공공데이터포털 활용신청과 키를 확인하세요)" : `응답을 읽을 수 없음 (${res.status})`;
      }
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    if (attempt < TRIES) await new Promise((r) => setTimeout(r, 1000 * attempt));
  }

  throw new Error(`${label} 실패: ${lastError}`);
}
