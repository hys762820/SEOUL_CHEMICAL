import { sampleSms } from "./sample";
import { solapiSms } from "./solapi";
import type { SmsProvider } from "./types";

// 문자 업체: 솔라피 키 세 개(SOLAPI_API_KEY · SOLAPI_API_SECRET · SOLAPI_SENDER)가 다 있으면 솔라피, 아니면 샘플.
// 실제로 보낼지는 부르는 쪽이 REAL_SEND_ENABLED 로 정한다 (키가 있어도 그 값이 없으면 모의 발송, AGENTS.md).

/** 솔라피 키가 다 있으면 그 업체, 없으면 null */
export function getSmsProvider(): SmsProvider | null {
  const key = process.env.SOLAPI_API_KEY?.trim();
  const secret = process.env.SOLAPI_API_SECRET?.trim();
  const from = process.env.SOLAPI_SENDER?.replace(/\D/g, "");
  return key && secret && from ? solapiSms(key, secret, from) : null;
}

export { sampleSms };
export type { SmsProvider, SmsResult } from "./types";
