import { sampleSms } from "./sample";
import { relaySms } from "./relay";
import { solapiSms } from "./solapi";
import type { SmsProvider } from "./types";

// 문자 업체: 솔라피 키 세 개(SOLAPI_API_KEY · SOLAPI_API_SECRET · SOLAPI_SENDER)가 다 있으면 솔라피, 아니면 샘플.
// 실제로 보낼지는 부르는 쪽이 REAL_SEND_ENABLED 로 정한다 (키가 있어도 그 값이 없으면 모의 발송, AGENTS.md).

// 문자 중계(SMS_RELAY_URL · SMS_RELAY_SECRET)가 있으면 중계를 먼저 쓴다: 배포(Vercel)는 IP가 바뀌어 솔라피에 직접 못 보낸다 (sms-relay.mjs).

/** 중계 주소가 있으면 중계, 솔라피 키가 다 있으면 솔라피, 없으면 null */
export function getSmsProvider(): SmsProvider | null {
  const relayUrl = process.env.SMS_RELAY_URL?.trim();
  const relaySecret = process.env.SMS_RELAY_SECRET?.trim();
  if (relayUrl && relaySecret) return relaySms(relayUrl, relaySecret);
  const key = process.env.SOLAPI_API_KEY?.trim();
  const secret = process.env.SOLAPI_API_SECRET?.trim();
  const from = process.env.SOLAPI_SENDER?.replace(/\D/g, "");
  return key && secret && from ? solapiSms(key, secret, from) : null;
}

export { sampleSms };
export type { SmsProvider, SmsResult } from "./types";
