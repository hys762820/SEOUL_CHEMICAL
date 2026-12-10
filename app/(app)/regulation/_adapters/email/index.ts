// 메일 어댑터 고르기.
// 기본은 모의 발송이다. 실제 발송은 공용 SMTP(lib/adapters/sender/mail.ts)를 쓴다(real.ts, 2026-12-09 72단계).
// REAL_SEND_ENABLED='true'이고 SMTP 값이 있을 때만 실제로 보낸다. REAL_SEND_ENABLED가 'true'인데 SMTP 값이 없으면 경고를 내고 모의 발송.
// forceMock(dry-run 등)이면 설정과 상관없이 모의 발송.

import { createRealEmailAdapter } from "./real";
import { createMockEmailAdapter } from "./sample";
import type { EmailAdapter } from "./types";

export type { EmailAdapter, EmailMessage, SendResult } from "./types";

export const NO_REAL_SERVICE_WARNING = "REAL_SEND_ENABLED가 true지만 메일 설정(SMTP)이 없어 모의 발송합니다.";

/** 지금 실제로 메일을 보내는지(REAL_SEND_ENABLED='true' 이고 실제 구현(SMTP 값)이 있을 때만). 화면 "현재 모의 발송" 표시에 쓴다 */
export function isRealSendOn(): boolean {
  return process.env.REAL_SEND_ENABLED === "true" && createRealEmailAdapter() !== null;
}

export function getEmailAdapter(log: (line: string) => void = console.log, opts: { forceMock?: boolean } = {}): EmailAdapter {
  if (opts.forceMock) return createMockEmailAdapter(log);
  const realEnabled = process.env.REAL_SEND_ENABLED === "true";
  const real = realEnabled ? createRealEmailAdapter(log) : null;
  if (real) return real;
  return createMockEmailAdapter(log, realEnabled ? NO_REAL_SERVICE_WARNING : undefined);
}
