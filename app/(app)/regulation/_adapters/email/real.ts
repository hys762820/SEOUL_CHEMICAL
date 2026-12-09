// 실제 구현(2026-12-09, 72단계): 팀 공용 SMTP 발송(lib/adapters/sender/mail.ts mailEnv·sendMails)을 그대로 쓴다. 새 메일 코드는 만들지 않는다.
// - SMTP 값(SMTP_HOST·SMTP_PORT·SMTP_USER·SMTP_PASS·MAIL_FROM, 기상·견적과 같은 공용 값)이 없으면 null(고르는 곳이 모의 발송으로 간다).
// - 받는 사람마다 한 통씩 보낸다(sendMails 가 이미 그렇게 한다: 다른 주소가 서로 보이지 않음).
// - 실패 수만 경고에 넣는다. 실패 원문(lastError)은 주소가 들어 있을 수 있어 터미널 로그에만 한 줄 찍는다.

import { mailEnv, sendMails } from "@/lib/adapters/sender/mail";
import type { EmailAdapter, EmailMessage, SendResult } from "./types";

export function createRealEmailAdapter(log: (line: string) => void = console.log): EmailAdapter | null {
  if (!mailEnv()) return null;
  return {
    mode: "real",
    async send(message: EmailMessage): Promise<SendResult> {
      if (message.to.length === 0) return { mode: "real", sent: 0, failed: 0, warning: "받는 사람이 없습니다" };
      const r = await sendMails(message.to, message.subject, message.html, message.text);
      if (r.fail > 0 && r.lastError) log(`메일 발송 실패(마지막 오류): ${r.lastError}`);
      return { mode: "real", sent: r.ok, failed: r.fail, ...(r.fail > 0 ? { warning: `메일 ${r.fail}통 실패` } : {}) };
    },
  };
}
