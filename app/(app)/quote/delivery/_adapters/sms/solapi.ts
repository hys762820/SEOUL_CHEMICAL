import { createHmac, randomBytes } from "node:crypto";
import type { SmsProvider, SmsResult } from "./types";

// 솔라피 문자 발송 (https://solapi.com). 인증: HMAC-SHA256(secret, date + salt).
// 솔라피 API 키에는 허용 IP가 필요하다. 문자는 직접 등록한 고정 IP에서만 보낼 수 있다 (클라우드 리전 대역은 문자에 안 됨, 2026-12-11 확인).
// 그래서 배포(Vercel)에서는 문자 중계(relay.ts · sms-relay.mjs)를 거친다.
// 발신번호는 솔라피 콘솔에 미리 등록한 번호만 쓸 수 있다.

const URL = "https://api.solapi.com/messages/v4/send-many/detail";

function authHeader(key: string, secret: string): string {
  const date = new Date().toISOString();
  const salt = randomBytes(16).toString("hex");
  const signature = createHmac("sha256", secret).update(date + salt).digest("hex");
  return `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`;
}

export function solapiSms(key: string, secret: string, from: string): SmsProvider {
  return {
    name: "solapi",
    async send(to: string, text: string, subject?: string): Promise<SmsResult> {
      const res = await fetch(URL, {
        method: "POST",
        headers: { Authorization: authHeader(key, secret), "Content-Type": "application/json" },
        // 형식(SMS/LMS)은 글 길이로 솔라피가 정한다. 제목은 장문일 때만 쓰인다
        body: JSON.stringify({ messages: [{ to, from, text, ...(subject ? { subject: subject.slice(0, 40) } : {}) }] }),
        signal: AbortSignal.timeout(15000),
      });
      const body = (await res.json().catch(() => null)) as { errorCode?: string; errorMessage?: string; failedMessageList?: { statusMessage?: string; statusCode?: string }[] } | null;
      if (!res.ok) return { ok: false, detail: `솔라피 ${res.status}: ${body?.errorMessage ?? body?.errorCode ?? "오류"}` };
      const failed = body?.failedMessageList ?? [];
      if (failed.length) return { ok: false, detail: `솔라피 접수 실패: ${failed[0].statusMessage ?? failed[0].statusCode ?? "알 수 없음"}` };
      return { ok: true, detail: "솔라피 접수" };
    },
  };
}
