// 메일 어댑터 고르기.
// 기본은 모의 발송이다. REAL_SEND_ENABLED가 'true'이고 실제 구현이 있을 때만 실제로 보낸다.
// 실제 메일 서비스(업체)는 아직 정하지 않아서 실제 구현이 없다. 그래서 지금은 항상 모의 발송이고,
// REAL_SEND_ENABLED가 'true'면 "실제 메일 서비스가 아직 없음" 경고를 낸다.
// 실제 구현을 만들면 real.ts에 두고 아래 createRealEmailAdapter 자리에 연결한다.

import { createMockEmailAdapter } from "./sample";
import type { EmailAdapter } from "./types";

export type { EmailAdapter, EmailMessage, SendResult } from "./types";

/** 실제 구현. 아직 없어서 null을 돌려준다. */
function createRealEmailAdapter(): EmailAdapter | null {
  return null;
}

export const NO_REAL_SERVICE_WARNING =
  "REAL_SEND_ENABLED가 true지만 실제 메일 서비스가 아직 없어 모의 발송합니다.";

/** 지금 실제로 메일을 보내는지(REAL_SEND_ENABLED='true' 이고 실제 구현이 있을 때만). 화면 "현재 모의 발송" 표시에 쓴다 */
export function isRealSendOn(): boolean {
  return process.env.REAL_SEND_ENABLED === "true" && createRealEmailAdapter() !== null;
}

export function getEmailAdapter(log: (line: string) => void = console.log): EmailAdapter {
  const realEnabled = process.env.REAL_SEND_ENABLED === "true";
  const real = realEnabled ? createRealEmailAdapter() : null;
  if (real) return real;
  return createMockEmailAdapter(log, realEnabled ? NO_REAL_SERVICE_WARNING : undefined);
}
